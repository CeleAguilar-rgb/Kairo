import { Inject, Injectable } from '@nestjs/common'
import type { TransactionKind } from '@kairo/shared'
import { and, desc, eq, gte, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { debts, transactions } from '../../db/schema/finance.js'

export type NewTransaction = {
  kind: TransactionKind
  amountCents: number
  currency: string
  concept: string
  note: string
  occurredOn: string
  categoryId: string | null
  cardId: string | null
  savingId: string | null
  debtId: string | null
  repeatMonthly: boolean
  paidWithCardId?: string | null
  installments?: number | null
  toCardId?: string | null
}

// ¿Es una compra con una tarjeta que lleva su deuda? Lo decide la base al guardar, nunca quien manda la petición.
const onCreditOf = (userId: string, data: NewTransaction) =>
  data.kind === 'expense' && data.cardId && !data.paidWithCardId
    ? sql<boolean>`exists (select 1 from ${debts} where ${debts.cardId} = ${data.cardId} and ${debts.userId} = ${userId} and ${debts.deletedAt} is null)`
    : sql<boolean>`false`

@Injectable()
export class TransactionsRepository {
  // @Inject() explícito: mismo motivo que en tasks.repository.ts.
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  // Del más nuevo al más viejo; dentro de un mismo día, lo último que se agregó queda arriba.
  findFrom(userId: string, from: string) {
    return this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), gte(transactions.occurredOn, from)))
      .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
  }

  findOne(userId: string, id: string) {
    return this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId), isNull(transactions.deletedAt)))
      .then((rows) => rows[0])
  }

  async create(userId: string, data: NewTransaction) {
    const [row] = await this.db.insert(transactions).values({ userId, ...data, onCredit: onCreditOf(userId, data) }).returning()
    if (!row) throw new Error('No se pudo crear el movimiento.')
    return row
  }

  // El cobro que la tarea programada anota solo (finance.jobs.ts). Es el único lugar que pone `membershipId`.
  async createMembershipCharge(userId: string, membershipId: string, data: NewTransaction) {
    const [row] = await this.db.insert(transactions).values({ userId, membershipId, ...data, onCredit: onCreditOf(userId, data) }).returning()
    if (!row) throw new Error('No se pudo anotar el cobro.')
    return row
  }

  // ¿Ya se anotó el cobro de esa membresía ese día? Cuenta también los que están en la papelera: si la persona borró
  // el cobro automático, no vuelve a aparecer.
  async hasMembershipCharge(userId: string, membershipId: string, day: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.membershipId, membershipId), eq(transactions.occurredOn, day)))
      .limit(1)
    return Boolean(row)
  }

  // `membershipId` no está en los campos editables: un movimiento que nació de una membresía conserva su
  // origen aunque se corrija.
  async update(userId: string, id: string, data: NewTransaction) {
    const [row] = await this.db
      .update(transactions)
      .set({
        ...data,
        updatedAt: new Date(),
        // Si sigue siendo la misma compra con la misma tarjeta, conserva lo que era: corregir una compra vieja no
        // la vuelve "a crédito".
        onCredit: sql`case when ${transactions.kind} = ${data.kind} and ${transactions.cardId} is not distinct from ${data.cardId} and (${transactions.paidWithCardId} is null) = ${!data.paidWithCardId}::boolean then ${transactions.onCredit} else ${onCreditOf(userId, data)} end`,
      })
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId), isNull(transactions.deletedAt)))
      .returning()
    return row
  }

  async softDelete(userId: string, id: string) {
    const [row] = await this.db
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId), isNull(transactions.deletedAt)))
      .returning({ id: transactions.id })
    return row
  }

  async restore(userId: string, id: string) {
    await this.db
      .update(transactions)
      .set({ deletedAt: null })
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
  }

  // --- Lo que se calcula de los movimientos (SUM, nunca un saldo guardado) -----------------------------

  // Lo ahorrado en un ahorro: aportes menos retiros. `excludeId` deja fuera un movimiento (el que se está
  // corrigiendo) para que no cuente contra sí mismo al revisar el límite.
  async savedOf(userId: string, savingId: string, excludeId: string | null = null): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(case when ${transactions.kind} = 'saving_deposit' then ${transactions.amountCents} when ${transactions.kind} = 'saving_withdrawal' then -${transactions.amountCents} else 0 end), 0)` })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.savingId, savingId),
          isNull(transactions.deletedAt),
          excludeId ? ne(transactions.id, excludeId) : undefined,
        ),
      )
    return Math.max(0, Number(row?.total ?? 0))
  }

  // Lo comprado a crédito con una tarjeta (sube su deuda).
  async creditOf(userId: string, cardId: string): Promise<number> {
    return (await this.creditTotals(userId)).get(cardId) ?? 0
  }

  async creditTotals(userId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ cardId: transactions.cardId, total: sql<string>`coalesce(sum(${transactions.amountCents}), 0)` })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.onCredit, true), isNull(transactions.deletedAt), isNotNull(transactions.cardId)))
      .groupBy(transactions.cardId)
    return new Map(rows.map((row) => [row.cardId as string, Number(row.total)]))
  }

  // Las compras a meses sin intereses que suben la deuda de alguna tarjeta: con ellas se arma el pago del mes.
  installmentPurchases(userId: string) {
    return this.db
      .select({ cardId: transactions.cardId, amountCents: transactions.amountCents, occurredOn: transactions.occurredOn, installments: transactions.installments })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.onCredit, true), isNull(transactions.deletedAt), isNotNull(transactions.cardId), isNotNull(transactions.installments)))
  }

  // Lo que los movimientos vivos le han sumado y restado a unas cuentas (el efectivo). Lo que se pagó al momento
  // con otra cuenta sale de esa otra, no de la tarjeta con la que se compró.
  async movedIn(userId: string, cardIds: string[]): Promise<number> {
    if (cardIds.length === 0) return 0
    const ids = sql.join(cardIds.map((id) => sql`${id}::uuid`), sql`, `)
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(case
          when ${transactions.kind} = 'transfer' then
            (case when ${transactions.toCardId} in (${ids}) then ${transactions.amountCents} else 0 end)
            - (case when ${transactions.cardId} in (${ids}) then ${transactions.amountCents} else 0 end)
          when ${transactions.paidWithCardId} is not null then
            (case when ${transactions.paidWithCardId} in (${ids}) then -${transactions.amountCents} else 0 end)
          when ${transactions.cardId} in (${ids}) then
            (case when ${transactions.kind} in ('income', 'saving_withdrawal', 'adjustment_in') then ${transactions.amountCents} else -${transactions.amountCents} end)
          else 0 end), 0)`,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt)))
    return Number(row?.total ?? 0)
  }

  // Lo pagado de una deuda: la suma de sus pagos.
  async paidOf(userId: string, debtId: string, excludeId: string | null = null): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(${transactions.amountCents}), 0)` })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.debtId, debtId),
          eq(transactions.kind, 'debt_payment'),
          isNull(transactions.deletedAt),
          excludeId ? ne(transactions.id, excludeId) : undefined,
        ),
      )
    return Number(row?.total ?? 0)
  }

  // Lo ahorrado en cada ahorro de una persona, de un golpe.
  async savedTotals(userId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .select({
        savingId: transactions.savingId,
        total: sql<string>`coalesce(sum(case when ${transactions.kind} = 'saving_deposit' then ${transactions.amountCents} when ${transactions.kind} = 'saving_withdrawal' then -${transactions.amountCents} else 0 end), 0)`,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), isNotNull(transactions.savingId)))
      .groupBy(transactions.savingId)
    return new Map(rows.map((row) => [row.savingId as string, Number(row.total)]))
  }

  // Lo pagado de cada deuda y el día de su último pago, de un golpe.
  async debtTotals(userId: string): Promise<Map<string, { paidCents: number; lastPaymentOn: string | null }>> {
    const rows = await this.db
      .select({
        debtId: transactions.debtId,
        total: sql<string>`coalesce(sum(${transactions.amountCents}), 0)`,
        lastPaymentOn: sql<string | null>`max(${transactions.occurredOn})`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.kind, 'debt_payment'),
          isNull(transactions.deletedAt),
          isNotNull(transactions.debtId),
        ),
      )
      .groupBy(transactions.debtId)
    return new Map(rows.map((row) => [row.debtId as string, { paidCents: Number(row.total), lastPaymentOn: row.lastPaymentOn }]))
  }

  // Lo que te quedaba antes de `from` (sin incluirlo): ingresos − gastos − aportes a ahorros + retiros −
  // pagos de deuda de todos los movimientos vivos anteriores. Es el punto de partida del sobrante que pasa
  // de un mes a otro (decisión #65); lo que está en la papelera no cuenta.
  async netBefore(userId: string, from: string): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(case when ${transactions.kind} in ('income', 'saving_withdrawal', 'adjustment_in') then ${transactions.amountCents} else -${transactions.amountCents} end), 0)`,
      })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), ne(transactions.kind, 'transfer'), eq(transactions.onCredit, false), lt(transactions.occurredOn, from)))
    return Number(row?.total ?? 0)
  }

  // Lo gastado por categoría en un rango de días (de `from` incluido a `until` sin incluir). Una fila con
  // categoryId nulo es un gasto sin categoría (la categoría se purgó de la papelera).
  async spentByCategory(userId: string, from: string, until: string) {
    const rows = await this.db
      .select({ categoryId: transactions.categoryId, total: sql<string>`coalesce(sum(${transactions.amountCents}), 0)` })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.kind, 'expense'),
          isNull(transactions.deletedAt),
          gte(transactions.occurredOn, from),
          lt(transactions.occurredOn, until),
        ),
      )
      .groupBy(transactions.categoryId)
    return rows.map((row) => ({ categoryId: row.categoryId, cents: Number(row.total) }))
  }
}
