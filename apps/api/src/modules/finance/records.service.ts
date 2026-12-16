import { Inject, Injectable } from '@nestjs/common'
import { FALLBACK_CATEGORY_KEY } from '@kairo/shared'
import { CardDebtsService } from './card-debts.service.js'
import { CardsRepository } from './cards.repository.js'
import { CategoriesRepository } from './categories.repository.js'
import { DebtsRepository } from './debts.repository.js'
import { toCard, toCategory, toDebt, toMembership, toSaving, toTransaction } from './finance-mappers.js'
import { MembershipChargesRepository } from './membership-charges.repository.js'
import { MembershipChargesService } from './membership-charges.service.js'
import { MembershipsRepository } from './memberships.repository.js'
import { SavingsRepository } from './savings.repository.js'
import { SettingsRepository } from './settings.repository.js'
import { TransactionsRepository } from './transactions.repository.js'

// Desde ayer en UTC: así "hoy" entra en cualquier zona horaria.
const settledSince = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

// Las lecturas de Finanzas devuelven hechos crudos (decisión #38): las filas tal cual, más lo ahorrado y lo
// pagado, que sí salen de un SUM sobre TODOS los movimientos (no solo los de la ventana). Los totales del mes,
// el presupuesto, la gráfica de 6 meses y los textos ("Aparta $760 al mes…") los arma el Next.js de en medio
// con estas filas, igual que antes de la API.
@Injectable()
export class RecordsService {
  constructor(
    @Inject(CardsRepository) private readonly cardsRepository: CardsRepository,
    @Inject(CategoriesRepository) private readonly categoriesRepository: CategoriesRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
    @Inject(SavingsRepository) private readonly savingsRepository: SavingsRepository,
    @Inject(DebtsRepository) private readonly debtsRepository: DebtsRepository,
    @Inject(MembershipsRepository) private readonly membershipsRepository: MembershipsRepository,
    @Inject(SettingsRepository) private readonly settingsRepository: SettingsRepository,
    @Inject(MembershipChargesRepository) private readonly chargesRepository: MembershipChargesRepository,
    @Inject(MembershipChargesService) private readonly chargesService: MembershipChargesService,
    @Inject(CardDebtsService) private readonly cardDebtsService: CardDebtsService,
  ) {}

  // Todo lo que necesitan las cinco pestañas. `from` es el primer día que interesa de los movimientos (el
  // inicio de la ventana de 6 meses de la gráfica).
  async getRecords(userId: string, from: string) {
    await this.categoriesRepository.ensureDefaults(userId)

    const [cards, archivedCards, categories, transactions, openingBalanceCents, savings, debts, savedTotals, debtTotals, memberships, settings] = await Promise.all([
      this.cardsRepository.findLive(userId),
      this.cardsRepository.findArchived(userId),
      this.categoriesRepository.findLive(userId),
      this.transactionsRepository.findFrom(userId, from),
      this.transactionsRepository.netBefore(userId, from),
      this.savingsRepository.findLive(userId),
      this.debtsRepository.findLive(userId),
      this.transactionsRepository.savedTotals(userId),
      this.transactionsRepository.debtTotals(userId),
      this.membershipsRepository.findLive(userId),
      this.settingsRepository.find(userId),
    ])

    const settled = await this.chargesRepository.settledFrom(userId, settledSince())
    const cashCards = cards.filter((card) => card.kind === 'cash')
    const [creditTotals, cardDebts, cashMoved] = await Promise.all([
      this.transactionsRepository.creditTotals(userId),
      this.cardDebtsService.summaries(userId),
      this.transactionsRepository.movedIn(userId, cashCards.map((card) => card.id)),
    ])

    // Un gasto cuya categoría ya no está (se borró) se cuenta en "Otros"; un ingreso, en "Otro". Los
    // movimientos no se tocan al borrar la categoría: por eso "Deshacer" no tiene que mover nada.
    const liveIds = new Set(categories.map((category) => category.id))
    const fallbackFor = {
      expense: categories.find((category) => category.key === FALLBACK_CATEGORY_KEY)?.id ?? null,
      income: categories.find((category) => category.key === 'income-other')?.id ?? null,
    }

    return {
      cards: cards.map(toCard),
      archivedCards: archivedCards.map(toCard),
      categories: categories.map(toCategory),
      transactions: transactions.map((row) => {
        if (row.kind !== 'expense' && row.kind !== 'income') return toTransaction(row, null)
        const categoryId = row.categoryId && liveIds.has(row.categoryId) ? row.categoryId : fallbackFor[row.kind]
        return toTransaction(row, categoryId)
      }),
      // Lo que te quedaba antes de `from`: de aquí arranca el sobrante que pasa de un mes a otro (decisión #65).
      openingBalanceCents,
      // Cuánto se trae en efectivo, entre todas sus cuentas de efectivo. null = todavía no tiene ninguna.
      cashBalanceCents: cashCards.length > 0 ? cashMoved + cashCards.reduce((sum, card) => sum + card.balanceAdjustCents, 0) : null,
      savings: savings.map((row) => toSaving(row, savedTotals.get(row.id) ?? 0)),
      debts: debts.map((row) => {
        const paid = debtTotals.get(row.id) ?? { paidCents: 0, lastPaymentOn: null }
        if (!row.cardId) return toDebt(row, paid)
        const card = cardDebts.find((item) => item.debtId === row.id)
        const totalCents = Math.max(0, row.totalCents + (creditTotals.get(row.cardId) ?? 0))
        return toDebt({ ...row, totalCents, nextPaymentOn: card?.dueOn ?? null }, paid)
      }),
      memberships: memberships.map((row) => toMembership(row, settled.get(row.id))),
      budgetAlerts: { at80: settings?.budgetAlertAt80 ?? true, overLimit: settings?.budgetAlertOver ?? true },
    }
  }

  // Lo mínimo que leen Inicio ("Próximos pagos"), la Agenda y la pestaña Membresías: las membresías (activas y
  // en pausa), las tarjetas con las que se pagan y los cobros de los últimos 60 días (más los pendientes).
  async getMemberships(userId: string) {
    await this.chargesService.ensureDue(userId)
    const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const [cards, memberships, charges, settled] = await Promise.all([
      this.cardsRepository.findLive(userId),
      this.membershipsRepository.findLive(userId),
      this.chargesRepository.findRecent(userId, since),
      this.chargesRepository.settledFrom(userId, settledSince()),
    ])
    return { cards: cards.map(toCard), memberships: memberships.map((row) => toMembership(row, settled.get(row.id))), charges, cardDebts: await this.cardDebtsService.summaries(userId) }
  }
}
