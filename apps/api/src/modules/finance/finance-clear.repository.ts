import { Inject, Injectable } from '@nestjs/common'
import { and, eq, gte, isNull, lte } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { periodRange } from '@kairo/shared'
import { transactions } from '../../db/schema/finance.js'

export type FinanceCleared = { transactions: number }

@Injectable()
export class FinanceClearRepository {
  // @Inject() explícito: mismo motivo que en tasks.repository.ts.
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  // Manda a la papelera los MOVIMIENTOS de una quincena (decisión #68), todos con la misma hora (`deleted_at`).
  // Ahorros, deudas, membresías, tarjetas y categorías no se tocan: solo los números. Un movimiento de ahorro o de
  // pago de deuda sí se va (también es un movimiento), pero la meta o la deuda se queda. Cada uno se recupera solo
  // desde la Papelera.
  async clearPeriod(userId: string, period: string): Promise<FinanceCleared> {
    const range = periodRange(period)
    const rows = await this.db
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), gte(transactions.occurredOn, range.from), lte(transactions.occurredOn, range.to)))
      .returning({ id: transactions.id })
    return { transactions: rows.length }
  }
}
