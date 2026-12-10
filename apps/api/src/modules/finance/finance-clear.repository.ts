import { Inject, Injectable } from '@nestjs/common'
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { type ClearFinancePart, FINANCE_CURRENCY, periodRange, type TRANSACTION_KINDS } from '@kairo/shared'
import { transactions } from '../../db/schema/finance.js'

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
  // Con 'left', además deja "Te queda" en cero al final de la quincena: lo que sobre o falte (incluido lo que se
  // traía de antes) se anota como un ajuste con fecha de hoy, sin salirse de la quincena.
  async clearPeriod(userId: string, period: string, today: string, parts?: ClearFinancePart[]): Promise<FinanceCleared> {
    const range = periodRange(period)
    const live = and(eq(transactions.userId, userId), isNull(transactions.deletedAt))
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .update(transactions)
        .set({ deletedAt: new Date() })
        .where(and(live, gte(transactions.occurredOn, range.from), lte(transactions.occurredOn, range.to), parts ? inArray(transactions.kind, parts.flatMap((part) => KINDS_OF[part])) : undefined))
        .returning({ id: transactions.id })
      if (!parts?.includes('left')) return { transactions: rows.length }

      const [sum] = await tx
        .select({
          total: sql<string>`coalesce(sum(case when ${transactions.kind} in ('income', 'saving_withdrawal', 'adjustment_in') then ${transactions.amountCents} else -${transactions.amountCents} end), 0)`,
        })
        .from(transactions)
        .where(and(live, eq(transactions.onCredit, false), lte(transactions.occurredOn, range.to)))
      const left = Number(sum?.total ?? 0)
      if (left === 0) return { transactions: rows.length, adjusted: false }

      await tx.insert(transactions).values({
        userId,
        kind: left > 0 ? 'adjustment_out' : 'adjustment_in',
        amountCents: Math.abs(left),
        currency: FINANCE_CURRENCY,
        concept: 'Ajuste',
        note: 'Te queda en cero al limpiar',
        occurredOn: today < range.from ? range.from : today > range.to ? range.to : today,
      })
      return { transactions: rows.length, adjusted: true }
    })
  }
}
