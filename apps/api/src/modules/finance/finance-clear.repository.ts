import { Inject, Injectable } from '@nestjs/common'
import { and, eq, isNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { cards, debts, memberships, savingsGoals, transactions } from '../../db/schema/finance.js'

export type FinanceCleared = { transactions: number; savings: number; debts: number; memberships: number; cards: number }

@Injectable()
export class FinanceClearRepository {
  // @Inject() explícito: mismo motivo que en tasks.repository.ts.
  constructor(@Inject(DB) private readonly db: PostgresJsDatabase) {}

  // Manda a la papelera TODO lo vivo de la persona en Finanzas, con la misma hora (`deleted_at`) y en una sola
  // transacción: o se va todo o no se va nada. Las categorías y los avisos de presupuesto son configuración, no
  // datos: se quedan. Cada fila se recupera sola desde la Papelera (un `deleted_at` igual a otro no las ata).
  async clearAll(userId: string): Promise<FinanceCleared> {
    const at = new Date()
    return this.db.transaction(async (tx) => {
      const move = async (table: typeof transactions | typeof savingsGoals | typeof debts | typeof memberships | typeof cards) => {
        const rows = await tx
          .update(table)
          .set({ deletedAt: at })
          .where(and(eq(table.userId, userId), isNull(table.deletedAt)))
          .returning({ id: table.id })
        return rows.length
      }
      return {
        transactions: await move(transactions),
        savings: await move(savingsGoals),
        debts: await move(debts),
        memberships: await move(memberships),
        cards: await move(cards),
      }
    })
  }
}
