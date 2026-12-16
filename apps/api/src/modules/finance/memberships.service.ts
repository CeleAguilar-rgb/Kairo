import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { type CardInput, chargesOn, FALLBACK_CATEGORY_KEY, FINANCE_CURRENCY, type MembershipChargeStatus, type MembershipInput, nextChargeOn } from '@kairo/shared'
import { CardsRepository } from './cards.repository.js'
import { CategoriesRepository } from './categories.repository.js'
import { toCard, toMembership } from './finance-mappers.js'
import { encodeFinanceUndo } from './finance-undo.js'
import { addDays } from './finance-utils.js'
import { MembershipChargesRepository } from './membership-charges.repository.js'
import { MembershipChargesService } from './membership-charges.service.js'
import { MembershipsRepository } from './memberships.repository.js'
import { TransactionsRepository } from './transactions.repository.js'

// Membresías y tarjetas. Las membresías con cobro salen en "Próximos pagos" de Inicio y en la Agenda: esas
// pantallas leen `GET /finance/memberships` (records.controller.ts) y calculan el próximo cobro con el día.
@Injectable()
export class MembershipsService {
  constructor(
    @Inject(MembershipsRepository) private readonly repository: MembershipsRepository,
    @Inject(CardsRepository) private readonly cardsRepository: CardsRepository,
    @Inject(MembershipChargesRepository) private readonly chargesRepository: MembershipChargesRepository,
    @Inject(MembershipChargesService) private readonly chargesService: MembershipChargesService,
    @Inject(CategoriesRepository) private readonly categoriesRepository: CategoriesRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
  ) {}

  // Marca cómo quedó un cobro. Solo 'paid' deja un gasto (con la fecha del cobro); cualquier otro estado manda a
  // la papelera el gasto que hubiera.
  // `paidOn` es el día con el que se anota el gasto cuando no es el del cobro (pago por adelantado).
  async setChargeStatus(userId: string, chargeId: string, status: MembershipChargeStatus, paidOn: string | null = null) {
    const found = await this.chargesRepository.findOne(userId, chargeId)
    if (!found) throw new NotFoundException({ code: 'CHARGE_NOT_FOUND', message: 'No encontramos ese cobro.' })
    const { charge, name, cardId, expenseId, expenseDeletedAt } = found

    let transactionId = expenseId
    if (status === 'paid') {
      if (expenseId && expenseDeletedAt) await this.transactionsRepository.restore(userId, expenseId)
      if (!expenseId) {
        // En "Membresías", o en "Otros" si la persona la borró (decisión #40).
        const category =
          (await this.categoriesRepository.findByKey(userId, 'memberships')) ??
          (await this.categoriesRepository.findByKey(userId, FALLBACK_CATEGORY_KEY))
        const created = await this.transactionsRepository.createMembershipCharge(userId, charge.membershipId, {
          kind: 'expense',
          amountCents: charge.amountCents,
          currency: charge.currency,
          concept: name,
          note: '',
          occurredOn: paidOn ?? charge.dueOn,
          categoryId: category?.id ?? null,
          cardId,
          savingId: null,
          debtId: null,
          repeatMonthly: false,
        })
        transactionId = created.id
      }
    } else if (expenseId && !expenseDeletedAt) {
      await this.transactionsRepository.softDelete(userId, expenseId)
    }

    await this.chargesRepository.setStatus(userId, chargeId, status, transactionId)
    return { id: chargeId, status }
  }

  // "Ya la pagué": paga el próximo cobro antes de que llegue su día. El gasto queda con fecha de hoy, que es cuando
  // salió el dinero, y el cobro ya no nace pendiente ese día. Repetirlo con el mismo día no hace nada.
  async payAhead(userId: string, id: string, dueOn: string) {
    const membership = await this.repository.findOne(userId, id)
    if (!membership) throw this.membershipNotFound()
    if (membership.status !== 'active') throw new BadRequestException({ code: 'MEMBERSHIP_PAUSED', message: 'Esa membresía está en pausa.' })

    await this.chargesService.ensureDue(userId)
    const today = await this.chargesService.todayOf(userId)
    const settled = (await this.chargesRepository.settledFrom(userId, today)).get(id) ?? []
    let next = nextChargeOn(membership, today)
    while (settled.includes(next) && next !== dueOn) next = nextChargeOn(membership, addDays(next, 1))
    if (next !== dueOn || !chargesOn(membership, dueOn)) throw new BadRequestException({ code: 'CHARGE_NOT_NEXT', message: 'Ese no es el próximo cobro. Recarga la página.' })

    const chargeId = await this.chargesRepository.ensure(userId, { membershipId: id, dueOn, amountCents: membership.amountCents, currency: membership.currency })
    return this.setChargeStatus(userId, chargeId, 'paid', today)
  }

  // Crea una membresía (membershipId null) o edita una existente (incluida pausarla o retomarla). El próximo
  // cobro no se guarda: se calcula al leer con el día de cobro.
  async save(userId: string, membershipId: string | null, input: MembershipInput) {
    if (input.cardId !== null && !(await this.cardsRepository.findOne(userId, input.cardId))) {
      throw new BadRequestException({ code: 'CARD_NOT_FOUND', message: 'Elige con qué se paga.' })
    }

    const data = {
      name: input.name,
      amountCents: input.amountCents,
      currency: FINANCE_CURRENCY,
      cadence: input.cadence,
      // Solo cuenta lo que pide cada frecuencia: lo demás no se guarda.
      chargeDay: input.cadence === 'weekly' ? null : input.chargeDay,
      chargeMonth: input.cadence === 'yearly' ? input.chargeMonth : null,
      chargeWeekday: input.cadence === 'weekly' ? input.chargeWeekday : null,
      cardId: input.cardId,
      notify: input.notify,
      status: input.status,
    }

    if (membershipId === null) return toMembership(await this.repository.create(userId, data))
    // Antes de cambiarla se completan los cobros que ya tocaban con los datos de antes.
    await this.chargesService.ensureDue(userId)
    const row = await this.repository.update(userId, membershipId, data)
    if (!row) throw this.membershipNotFound()
    return toMembership(row)
  }

  // Va a la papelera: el aviso trae "Deshacer".
  async delete(userId: string, id: string) {
    const removed = await this.repository.softDelete(userId, id)
    if (!removed) throw this.membershipNotFound()
    return { id, undoToken: encodeFinanceUndo({ type: 'membership', id }) }
  }

  // Solo alias y últimos 4 dígitos (regla 9 de CLAUDE.md): el efectivo no lleva números, y solo el crédito
  // lleva día de corte y de pago. La base misma rechaza un `last4` que no sean 4 dígitos (CHECK).
  async createCard(userId: string, input: CardInput) {
    const row = await this.cardsRepository.create(userId, {
      name: input.name,
      kind: input.kind,
      last4: input.kind === 'cash' ? null : input.last4,
      color: input.color,
      cutDay: input.kind === 'credit' ? input.cutDay : null,
      dueDay: input.kind === 'credit' ? input.dueDay : null,
    })
    return toCard(row)
  }

  // Borra una tarjeta junto con sus membresías (la pantalla ya las mostró en la confirmación). Los movimientos
  // pasados se quedan y siguen diciendo con cuál se pagaron. Va a la papelera: "Deshacer" devuelve las dos cosas.
  async deleteCard(userId: string, id: string) {
    const removed = await this.cardsRepository.deleteWithMemberships(userId, id)
    if (!removed) throw new NotFoundException({ code: 'CARD_NOT_FOUND', message: 'No encontramos esa tarjeta.' })
    return { id, undoToken: encodeFinanceUndo({ type: 'card', id, membershipIds: removed.membershipIds }) }
  }

  private membershipNotFound() {
    return new NotFoundException({ code: 'MEMBERSHIP_NOT_FOUND', message: 'No encontramos esa membresía.' })
  }
}
