import { Inject, Injectable } from '@nestjs/common'
import { CardsRepository } from './cards.repository.js'
import { TransactionsRepository } from './transactions.repository.js'

@Injectable()
export class CashService {
  // @Inject() explícito: mismo motivo que en tasks.controller.ts.
  constructor(
    @Inject(CardsRepository) private readonly cardsRepository: CardsRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
  ) {}

  // La persona dice cuánto trae de verdad. No se anota ningún movimiento (no es ingreso ni gasto): se guarda la
  // diferencia contra lo que dan sus movimientos, en su primera cuenta de efectivo. Si no tiene, se crea.
  async setBalance(userId: string, balanceCents: number) {
    let cash = (await this.cardsRepository.findLive(userId)).filter((card) => card.kind === 'cash')
    if (cash.length === 0) cash = [await this.cardsRepository.create(userId, { name: 'Efectivo', kind: 'cash', last4: null, color: 'sand', cutDay: null, dueDay: null })]
    const first = cash[0]!
    const others = cash.slice(1).reduce((sum, card) => sum + card.balanceAdjustCents, 0)
    const moved = await this.transactionsRepository.movedIn(userId, cash.map((card) => card.id))
    await this.cardsRepository.setBalanceAdjust(userId, first.id, balanceCents - moved - others)
    return { balanceCents }
  }
}
