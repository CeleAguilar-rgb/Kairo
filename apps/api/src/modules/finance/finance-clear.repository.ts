import { Inject, Injectable } from '@nestjs/common'
import { and, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { type ClearFinancePart, FINANCE_CURRENCY, periodRange, type TRANSACTION_KINDS } from '@kairo/shared'
import { membershipCharges, transactions } from '../../db/schema/finance.js'
import { addDays } from './finance-utils.js'

export type FinanceCleared = { transactions: number; adjusted?: boolean }

// Qué tipos de movimiento abarca cada parte que se puede limpiar.
const KINDS_OF: Record<ClearFinancePart, (typeof TRANSACTION_KINDS)[number][]> = {
  income: ['income'],
  expense: ['expense'],
  saving_debt: ['saving_deposit', 'saving_withdrawal', 'debt_payment'],
  left: ['adjustment_in', 'adjustment_out'],
}

@Injectable()
export class FinanceClearRepository {
  // @Inject() explícito: mismo motivo que en tasks.repository.ts.
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  // Manda a la papelera los MOVIMIENTOS de una quincena (decisión #68), todos con la misma hora (`deleted_at`).
  // Ahorros, deudas, membresías, tarjetas y categorías no se tocan: solo los números. Un movimiento de ahorro o de
  // pago de deuda sí se va (también es un movimiento), pero la meta o la deuda se queda. Cada uno se recupera solo
  // desde la Papelera.
  // Con 'left', además deja en cero "Traes" y "Te queda", con hasta dos ajustes: lo que se traía de antes se cancela
  // con fecha del día anterior a la quincena ("Traes" solo cuenta lo anterior a su primer día), y lo que sobre o
  // falte de la quincena misma, con fecha de hoy sin salirse de ella.
  async clearPeriod(userId: string, period: string, today: string, parts?: ClearFinancePart[]): Promise<FinanceCleared> {
    const range = periodRange(period)
    const live = and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
    return this.db.transaction(async (tx) => {
      const deletedAt = new Date()
      const rows = await tx
        .update(transactions)
        .set({ deletedAt })
        .where(and(live, gte(transactions.occurredOn, range.from), lte(transactions.occurredOn, range.to), parts ? inArray(transactions.kind, parts.flatMap((part) => KINDS_OF[part])) : undefined))
        .returning({ id: transactions.id })
      // Los cobros de membresía pagados con alguno de esos gastos se quedan pagados (membership-charges.repository.ts).
      if (rows.length > 0) {
        await tx
          .update(membershipCharges)
          .set({ keptPaidAt: deletedAt })
          .where(and(eq(membershipCharges.userId, userId), eq(membershipCharges.status, 'paid'), inArray(membershipCharges.transactionId, rows.map((row) => row.id))))
      }
      if (!parts?.includes('left')) return { transactions: rows.length }

      const zeroThrough = async (through: string, occurredOn: string) => {
        const [sum] = await tx
          .select({
            total: sql<string>`coalesce(sum(case when ${transactions.kind} in ('income', 'saving_withdrawal', 'adjustment_in') then ${transactions.amountCents} else -${transactions.amountCents} end), 0)`,
          })
          .from(transactions)
          .where(and(live, ne(transactions.kind, 'transfer'), eq(transactions.onCredit, false), lte(transactions.occurredOn, through)))
        const left = Number(sum?.total ?? 0)
        if (left === 0) return false

        await tx.insert(transactions).values({
          userId,
          kind: left > 0 ? 'adjustment_out' : 'adjustment_in',
          amountCents: Math.abs(left),
          currency: FINANCE_CURRENCY,
          concept: 'Ajuste',
          note: 'Te queda en cero al limpiar',
          occurredOn,
        })
        return true
      }

      // El orden importa: la segunda suma ya incluye el ajuste de la primera.
      const dayBefore = addDays(range.from, -1)
      const carried = await zeroThrough(dayBefore, dayBefore)
      const own = await zeroThrough(range.to, today < range.from ? range.from : today > range.to ? range.to : today)
      if (!carried && !own) return { transactions: rows.length, adjusted: false }
      return { transactions: rows.length, adjusted: true }
    })
  }
}
