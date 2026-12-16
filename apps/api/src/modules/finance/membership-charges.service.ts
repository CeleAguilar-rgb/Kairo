import { Inject, Injectable } from '@nestjs/common'
import { chargesOn } from '@kairo/shared'
import { AccountService } from '../../account/account.service.js'
import { addDays, todayIn } from './finance-utils.js'
import { MembershipChargesRepository } from './membership-charges.repository.js'
import { MembershipsRepository } from './memberships.repository.js'
import { TransactionsRepository } from './transactions.repository.js'

// Hasta cuántos días atrás se completan cobros (lo mismo que enseña la lista "Cobros").
const BACK_DAYS = 60

// Crea los cobros pendientes que ya tocaban y no existen, para no depender de que la tarea diaria haya corrido.
// Solo desde la última vez que se guardó cada membresía: así no inventa cobros de antes de crearla, de cuando
// estaba en pausa ni con un día de cobro que ya se cambió. Se puede llamar las veces que sea: no duplica.
@Injectable()
export class MembershipChargesService {
  constructor(
    @Inject(MembershipsRepository) private readonly membershipsRepository: MembershipsRepository,
    @Inject(MembershipChargesRepository) private readonly chargesRepository: MembershipChargesRepository,
    @Inject(TransactionsRepository) private readonly transactionsRepository: TransactionsRepository,
    @Inject(AccountService) private readonly accountService: AccountService,
  ) {}

  async todayOf(userId: string, now = new Date()) {
    const { profile } = await this.accountService.getMe(userId)
    return todayIn(profile.timezone, now)
  }

  async ensureDue(userId: string, now = new Date()) {
    const active = (await this.membershipsRepository.findLive(userId)).filter((membership) => membership.status === 'active')
    if (active.length === 0) return

    const { profile } = await this.accountService.getMe(userId)
    const today = todayIn(profile.timezone, now)
    const oldest = addDays(today, -BACK_DAYS)

    for (const membership of active) {
      const saved = todayIn(profile.timezone, membership.updatedAt)
      for (let day = saved > oldest ? saved : oldest; day <= today; day = addDays(day, 1)) {
        if (!chargesOn(membership, day)) continue
        // Un cobro anotado como gasto antes de que existieran los estados (aunque se haya borrado) no se repite.
        if (await this.transactionsRepository.hasMembershipCharge(userId, membership.id, day)) continue
        await this.chargesRepository.createPending(userId, { membershipId: membership.id, dueOn: day, amountCents: membership.amountCents, currency: membership.currency })
      }
    }
  }
}
