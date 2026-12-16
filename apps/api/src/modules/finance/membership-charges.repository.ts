import { Inject, Injectable } from '@nestjs/common'
import type { MembershipChargeStatus } from '@kairo/shared'
import { and, desc, eq, gte, isNull, or } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { membershipCharges, memberships, transactions } from '../../db/schema/finance.js'

type NewCharge = { membershipId: string; dueOn: string; amountCents: number; currency: string }

// Lo que se devuelve de un cobro. Un 'paid' cuyo gasto se borró vuelve a ser 'pending'; si el gasto se recupera,
// vuelve a 'paid'. La excepción es "Limpiar quincena" (`keptPaidAt`): se lleva los números, pero la membresía sí se
// pagó. Si después de recuperarlo se borra suelto, su `deleted_at` ya es otro y sí vuelve a 'pending'.
const expenseGone = (row: { charge: typeof membershipCharges.$inferSelect; expenseId: string | null; expenseDeletedAt: Date | null }) => {
  const kept = row.charge.keptPaidAt
  if (row.expenseId === null) return kept === null
  if (row.expenseDeletedAt === null) return false
  return kept?.getTime() !== row.expenseDeletedAt.getTime()
}

const toCharge = (row: { charge: typeof membershipCharges.$inferSelect; name: string; cardId: string | null; expenseId: string | null; expenseDeletedAt: Date | null }) => ({
  id: row.charge.id,
  membershipId: row.charge.membershipId,
  name: row.name,
  cardId: row.cardId,
  dueOn: row.charge.dueOn,
  amountCents: row.charge.amountCents,
  currency: row.charge.currency,
  status: row.charge.status === 'paid' && expenseGone(row) ? ('pending' as const) : row.charge.status,
})

@Injectable()
export class MembershipChargesRepository {
  // @Inject() explícito: mismo motivo que en tasks.repository.ts.
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  private select() {
    return this.db
      .select({ charge: membershipCharges, name: memberships.name, cardId: memberships.cardId, expenseId: transactions.id, expenseDeletedAt: transactions.deletedAt })
      .from(membershipCharges)
      .innerJoin(memberships, and(eq(memberships.id, membershipCharges.membershipId), eq(memberships.userId, membershipCharges.userId)))
      .leftJoin(transactions, and(eq(transactions.id, membershipCharges.transactionId), eq(transactions.userId, membershipCharges.userId)))
  }

  // Los cobros desde `since`, más los que sigan pendientes sin importar la fecha. Del más nuevo al más viejo.
  async findRecent(userId: string, since: string) {
    const rows = await this.select()
      .where(
        and(
          eq(membershipCharges.userId, userId),
          isNull(membershipCharges.deletedAt),
          isNull(memberships.deletedAt),
          or(gte(membershipCharges.dueOn, since), eq(membershipCharges.status, 'pending')),
        ),
      )
      .orderBy(desc(membershipCharges.dueOn), desc(membershipCharges.createdAt))
    return rows.map(toCharge)
  }

  // La fila completa (con su gasto, si tiene) para cambiarle el estado.
  findOne(userId: string, id: string) {
    return this.select()
      .where(and(eq(membershipCharges.id, id), eq(membershipCharges.userId, userId), isNull(membershipCharges.deletedAt), isNull(memberships.deletedAt)))
      .then((rows) => rows[0])
  }

  // false si ya existía el cobro de esa membresía ese día.
  async createPending(userId: string, charge: NewCharge): Promise<boolean> {
    const rows = await this.db.insert(membershipCharges).values({ userId, ...charge }).onConflictDoNothing().returning({ id: membershipCharges.id })
    return rows.length > 0
  }

  // El cobro de ese día, creándolo (o recuperándolo) si hace falta: para pagarlo antes de que toque.
  async ensure(userId: string, charge: NewCharge): Promise<string> {
    const [row] = await this.db
      .insert(membershipCharges)
      .values({ userId, ...charge })
      .onConflictDoUpdate({ target: [membershipCharges.membershipId, membershipCharges.dueOn], set: { deletedAt: null }, setWhere: eq(membershipCharges.userId, userId) })
      .returning({ id: membershipCharges.id })
    if (!row) throw new Error('No se pudo crear el cobro.')
    return row.id
  }

  // Los días de cobro que ya quedaron resueltos (pagados o cancelados) desde `since`, por membresía: el próximo
  // cobro se los salta.
  async settledFrom(userId: string, since: string): Promise<Map<string, string[]>> {
    const rows = await this.select().where(and(eq(membershipCharges.userId, userId), isNull(membershipCharges.deletedAt), isNull(memberships.deletedAt), gte(membershipCharges.dueOn, since)))
    const settled = new Map<string, string[]>()
    for (const charge of rows.map(toCharge)) {
      if (charge.status !== 'paid' && charge.status !== 'cancelled') continue
      settled.set(charge.membershipId, [...(settled.get(charge.membershipId) ?? []), charge.dueOn])
    }
    return settled
  }

  async setStatus(userId: string, id: string, status: MembershipChargeStatus, transactionId: string | null) {
    await this.db
      .update(membershipCharges)
      .set({ status, transactionId, keptPaidAt: null, updatedAt: new Date() })
      .where(and(eq(membershipCharges.id, id), eq(membershipCharges.userId, userId)))
  }
}
