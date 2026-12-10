import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import { type CardCreditInput, FINANCE_CURRENCY, nextChargeOn } from '@kairo/shared'
import { AccountService } from '../../account/account.service.js'
import { CardsRepository } from './cards.repository.js'
import { DebtsRepository } from './debts.repository.js'
import { addDays, todayIn } from './finance-utils.js'
import { TransactionsRepository } from './transactions.repository.js'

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
    const [rows, credit, paid, cards] = await Promise.all([
      this.debtsRepository.findLive(userId),
      this.transactionsRepository.creditTotals(userId),
      this.transactionsRepository.debtTotals(userId),
      this.cardsRepository.findLive(userId),
    ])
    const mine = rows.filter((row) => row.cardId)
    if (mine.length === 0) return []
    const { profile } = await this.accountService.getMe(userId)
    const today = todayIn(profile.timezone)

    return mine.map((row) => {
      const card = cards.find((item) => item.id === row.cardId)
      const totals = paid.get(row.id) ?? { paidCents: 0, lastPaymentOn: null }
      const owedCents = Math.max(0, row.totalCents + (credit.get(row.cardId!) ?? 0) - totals.paidCents)
      let dueOn: string | null = null
      if (card?.dueDay && row.monthlyPaymentCents && owedCents > 0) {
        const rule = { cadence: 'monthly' as const, chargeDay: card.dueDay, chargeMonth: null, chargeWeekday: null }
        const next = nextChargeOn(rule, today)
        const previous = nextChargeOn(rule, addDays(next, -31))
        dueOn = totals.lastPaymentOn && totals.lastPaymentOn > previous ? nextChargeOn(rule, addDays(next, 1)) : next
      }
      return { cardId: row.cardId!, debtId: row.id, name: row.name, owedCents, monthlyPaymentCents: row.monthlyPaymentCents, dueOn }
    })
  }
}
