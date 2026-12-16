import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import { type CardCreditInput, FINANCE_CURRENCY, nextChargeOn } from '@kairo/shared'
import { AccountService } from '../../account/account.service.js'
import { CardsRepository } from './cards.repository.js'
import { DebtsRepository } from './debts.repository.js'
import { addDays, todayIn } from './finance-utils.js'
import { TransactionsRepository } from './transactions.repository.js'

type InstallmentPurchase = { amountCents: number; occurredOn: string; installments: number | null }

// Lo que le toca a una compra a meses en el pago de `dueOn`. El primero es la primera fecha límite después de
// comprar; el último se lleva los centavos que no dividen exacto.
function installmentDue(purchase: InstallmentPurchase, dueOn: string, dueDay: number): number {
  const n = purchase.installments!
  const months = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
  const [year, month] = [Number(purchase.occurredOn.slice(0, 4)), Number(purchase.occurredOn.slice(5, 7))]
  const dueThatMonth = Math.min(dueDay, new Date(Date.UTC(year, month, 0)).getUTCDate())
  const k = months(dueOn) - months(purchase.occurredOn) + (Number(purchase.occurredOn.slice(8)) < dueThatMonth ? 1 : 0)
  if (k < 1 || k > n) return 0
  const share = Math.floor(purchase.amountCents / n)
  return k < n ? share : purchase.amountCents - share * (n - 1)
}

type DebtRow = Awaited<ReturnType<DebtsRepository['findLive']>>[number]

// Las deudas de tarjetas de crédito: una deuda ligada a la tarjeta. Las compras la suben y los pagos ("Pago
// deuda", como cualquier deuda) la bajan.
@Injectable()
export class CardDebtsService {
  constructor(
    @Inject(CardsRepository) private readonly cardsRepository: CardsRepository,
    @Inject(DebtsRepository) private readonly debtsRepository: DebtsRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
    @Inject(AccountService) private readonly accountService: AccountService,
  ) {}

  // El total de verdad de una deuda: en una de tarjeta, lo de arranque más lo comprado a crédito.
  async totalOf(userId: string, debt: DebtRow) {
    return debt.cardId ? debt.totalCents + (await this.transactionsRepository.creditOf(userId, debt.cardId)) : debt.totalCents
  }

  // "Lo que debes hoy y cuánto pagas al mes". La primera vez crea la deuda (desde ahí las compras con la tarjeta
  // son a crédito; las anteriores no cambian). Después ajusta el total para que lo que falte sea lo que se escribió.
  async setCredit(userId: string, cardId: string, input: CardCreditInput) {
    const card = await this.cardsRepository.findOne(userId, cardId)
    if (!card || card.kind !== 'credit') throw new BadRequestException({ code: 'CARD_NOT_CREDIT', message: 'Elige una tarjeta de crédito.' })

    const existing = await this.debtsRepository.findByCard(userId, cardId)
    // Si estaba en la papelera, vuelve: así nunca hay dos deudas de la misma tarjeta.
    if (existing?.deletedAt) await this.debtsRepository.restore(userId, existing.id)
    const paid = existing ? await this.transactionsRepository.paidOf(userId, existing.id) : 0
    const credit = await this.transactionsRepository.creditOf(userId, cardId)
    const data = {
      name: card.name,
      kind: 'card' as const,
      totalCents: input.owedCents + paid - credit,
      annualInterestPct: null,
      monthlyPaymentCents: input.monthlyPaymentCents,
      nextPaymentOn: null,
      cardId,
    }
    if (existing) await this.debtsRepository.update(userId, existing.id, data)
    else await this.debtsRepository.create(userId, { ...data, currency: FINANCE_CURRENCY })
    return { cardId }
  }

  // Lo que se debe en cada tarjeta y, si tiene pago por mes y fecha límite, cuándo toca el siguiente pago. Si ya
  // se pagó algo desde la fecha límite anterior, ese ciclo se da por cubierto y no sale.
  async summaries(userId: string) {
    const [rows, credit, paid, cards, purchases] = await Promise.all([
      this.debtsRepository.findLive(userId),
      this.transactionsRepository.creditTotals(userId),
      this.transactionsRepository.debtTotals(userId),
      this.cardsRepository.findLive(userId),
      this.transactionsRepository.installmentPurchases(userId),
    ])
    const mine = rows.filter((row) => row.cardId)
    if (mine.length === 0) return []
    const { profile } = await this.accountService.getMe(userId)
    const today = todayIn(profile.timezone)

    return mine.map((row) => {
      const card = cards.find((item) => item.id === row.cardId)
      const totals = paid.get(row.id) ?? { paidCents: 0, lastPaymentOn: null }
      const owedCents = Math.max(0, row.totalCents + (credit.get(row.cardId!) ?? 0) - totals.paidCents)
      const atMonths = purchases.filter((purchase) => purchase.cardId === row.cardId)
      let dueOn: string | null = null
      let paymentCents = row.monthlyPaymentCents ?? 0
      if (card?.dueDay && (row.monthlyPaymentCents || atMonths.length > 0) && owedCents > 0) {
        const rule = { cadence: 'monthly' as const, chargeDay: card.dueDay, chargeMonth: null, chargeWeekday: null }
        const next = nextChargeOn(rule, today)
        const previous = nextChargeOn(rule, addDays(next, -31))
        const due = totals.lastPaymentOn && totals.lastPaymentOn > previous ? nextChargeOn(rule, addDays(next, 1)) : next
        paymentCents += atMonths.reduce((sum, purchase) => sum + installmentDue(purchase, due, card.dueDay!), 0)
        if (paymentCents > 0) dueOn = due
      }
      // `monthlyPaymentCents` es lo que la persona escribió; `paymentCents`, lo que toca pagar ya con sus meses.
      return { cardId: row.cardId!, debtId: row.id, name: row.name, owedCents, monthlyPaymentCents: row.monthlyPaymentCents, paymentCents: Math.min(paymentCents, owedCents), dueOn }
    })
  }
}
