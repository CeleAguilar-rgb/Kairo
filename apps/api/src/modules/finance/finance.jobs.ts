import { Inject, Injectable } from '@nestjs/common'
import { chargesOn, FALLBACK_CATEGORY_KEY, periodOf, periodRange } from '@kairo/shared'
import { AccountService } from '../../account/account.service.js'
import { NotificationsService } from '../notifications/notifications.service.js'
import { CategoriesRepository } from './categories.repository.js'
import { addDays, formatMoney, spentPerCategory, todayIn } from './finance-utils.js'
import { MembershipChargesRepository } from './membership-charges.repository.js'
import { MembershipsRepository } from './memberships.repository.js'
import { SettingsRepository } from './settings.repository.js'
import { TransactionsRepository } from './transactions.repository.js'

type Membership = Awaited<ReturnType<MembershipsRepository['findActiveOfEveryone']>>[number]

// API pública de Finanzas para las tareas programadas (src/jobs). Corre una vez al día, para todas las personas;
// "hoy" es el día en la zona horaria de cada perfil. Todo es idempotente: correrlo dos veces el mismo día no anota
// dos cobros ni manda dos avisos.
@Injectable()
export class FinanceJobs {
  constructor(
    @Inject(MembershipsRepository) private readonly membershipsRepository: MembershipsRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
    @Inject(CategoriesRepository) private readonly categoriesRepository: CategoriesRepository,
    @Inject(SettingsRepository) private readonly settingsRepository: SettingsRepository,
    @Inject(AccountService) private readonly accountService: AccountService,
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService,
    @Inject(MembershipChargesRepository) private readonly chargesRepository: MembershipChargesRepository,
  ) {}

  async runDaily(now = new Date()) {
    const timezones = new Map<string, string | null>()
    // La zona de cada persona, una sola vez por vuelta. null = sin perfil (no debería pasar; se salta).
    const todayOf = async (userId: string) => {
      if (!timezones.has(userId)) {
        const timezone = await this.accountService
          .getMe(userId)
          .then(({ profile }) => profile.timezone)
          .catch(() => null)
        timezones.set(userId, timezone)
      }
      const timezone = timezones.get(userId)
      return timezone ? todayIn(timezone, now) : null
    }

    const memberships = await this.membershipsRepository.findActiveOfEveryone()
    let charged = 0
    let upcoming = 0
    for (const membership of memberships) {
      const today = await todayOf(membership.userId)
      if (!today) continue
      if (chargesOn(membership, today) && (await this.chargeMembership(membership, today))) charged++
      if (membership.notify && chargesOn(membership, addDays(today, 1)) && !(await this.isSettled(membership, addDays(today, 1))) && (await this.notifyTomorrowCharge(membership, addDays(today, 1)))) upcoming++
    }

    let budget = 0
    for (const userId of await this.categoriesRepository.usersWithLimits()) {
      const today = await todayOf(userId)
      if (today) budget += await this.budgetAlerts(userId, today, now)
    }

    return { charged, upcoming, budget }
  }

  // El día que toca, el cobro de una membresía nace como pendiente: el gasto se anota cuando la persona lo marca
  // pagado (memberships.service.ts). Si ya hay un cobro o un gasto de ese día, nada.
  private async chargeMembership(membership: Membership, today: string): Promise<boolean> {
    if (await this.transactionsRepository.hasMembershipCharge(membership.userId, membership.id, today)) return false
    return this.chargesRepository.createPending(membership.userId, {
      membershipId: membership.id,
      dueOn: today,
      amountCents: membership.amountCents,
      currency: membership.currency,
    })
  }

  // Si ya se pagó por adelantado, no se avisa que se va a cobrar.
  private async isSettled(membership: Membership, day: string): Promise<boolean> {
    return ((await this.chargesRepository.settledFrom(membership.userId, day)).get(membership.id) ?? []).includes(day)
  }

  private notifyTomorrowCharge(membership: Membership, tomorrow: string) {
    return this.notificationsService.notify(membership.userId, {
      title: `Mañana se cobra ${membership.name}`,
      body: `${formatMoney(membership.amountCents, membership.currency)} de tu membresía.`,
      link: '/finanzas/membresias',
      sourceType: 'membership',
      sourceId: membership.id,
      dedupeKey: `membership:${membership.id}:${tomorrow}`,
    })
  }

  // Los dos avisos del presupuesto (finance_settings; sin fila, los dos prendidos). Uno por categoría y por quincena
  // (decisión #68): la clave lleva la quincena, así la siguiente vuelve a avisar. Si ya se pasó, solo se avisa eso (el del 80% sobra).
  private async budgetAlerts(userId: string, today: string, now: Date): Promise<number> {
    const settings = await this.settingsRepository.find(userId)
    const at80 = settings?.budgetAlertAt80 ?? true
    const over = settings?.budgetAlertOver ?? true
    if (!at80 && !over) return 0

    const period = periodOf(today)
    const range = periodRange(period)
    const [live, spent] = await Promise.all([
      this.categoriesRepository.findLive(userId),
      this.transactionsRepository.spentByCategory(userId, range.from, addDays(range.to, 1)),
    ])
    const spentBy = spentPerCategory(live, spent, FALLBACK_CATEGORY_KEY)

    let sent = 0
    for (const category of live) {
      const limit = category.monthlyLimitCents
      const cents = spentBy.get(category.id) ?? 0
      if (category.kind !== 'expense' || !limit || cents < limit * 0.8) continue
      const isOver = cents > limit
      if (isOver ? !over : !at80) continue
      const created = await this.notificationsService.notify(
        userId,
        {
          title: isOver ? `Te pasaste del presupuesto de ${category.name}` : `Llevas el 80% de ${category.name}`,
          body: `${formatMoney(cents)} de ${formatMoney(limit)} esta quincena.`,
          link: '/finanzas/presupuesto',
          sourceType: 'budget',
          sourceId: category.id,
          dedupeKey: `${isOver ? 'budgetOver' : 'budget80'}:${category.id}:${period}`,
        },
        now,
      )
      if (created) sent++
    }
    return sent
  }
}
