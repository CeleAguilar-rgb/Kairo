'use server'

import {
  cashBalanceSchema,
  type ClearFinancePart,
  financeIdSchema,
  financePeriodSchema,
  financeUndoTokenSchema,
  MAX_AMOUNT_CENTS,
  periodRange,
  quickExpenseSchema,
  transactionSchema,
} from '@kairo/shared'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { api } from '@/lib/api-client'
import { fieldErrors } from '@/lib/form-errors'

import { apiFailure } from './action-errors'
import { failure, type FinanceActionResult } from './action-result'
import { getFinancePeriod, getFinanceSummary } from './api'
import type { FinanceRecords, Transaction } from './types'

// Las acciones de Movimientos. Una Server Action es un endpoint público: lo que llega NO se confía, se vuelve a
// validar con el mismo esquema del front (packages/shared), y ese esquema también es el contrato de
// `POST /v1/finance/transactions` en la API: ahí se revalida otra vez. La API pone el userId con el token
// (regla 2), filtra toda consulta por él (regla 3) y revisa lo que no se le puede confiar al front: que la
// cuenta, la categoría, el ahorro y la deuda que nombra el movimiento existan y sean de la persona, y que no
// se retire más de lo ahorrado ni se pague de más una deuda.

// Las cinco pestañas, Inicio y la Agenda leen de los mismos movimientos.
function refresh() {
  revalidatePath('/finanzas', 'layout')
  revalidatePath('/')
  revalidatePath('/agenda')
}

// Crea un movimiento (transactionId null) o corrige uno existente.
export async function saveTransactionAction(transactionId: string | null, raw: unknown): Promise<FinanceActionResult> {
  if (transactionId !== null && !financeIdSchema.safeParse(transactionId).success) return failure('No encontramos ese movimiento.')
  const parsed = transactionSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }

  try {
    const transaction =
      transactionId === null
        ? await api.post<Transaction>('/finance/transactions', parsed.data)
        : await api.patch<Transaction>(`/finance/transactions/${transactionId}`, parsed.data)
    refresh()
    return { ok: true, id: transaction.id }
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar el movimiento. Intenta de nuevo.')
  }
}

// Captura rápida (Atajos.dc.html, "+" → Gasto: "Tacos 250"): un gasto en "Otros", sin tarjeta. Quien lo quiera en
// otra categoría lo corrige después en Movimientos ("Más opciones" lleva ahí). "Otros" se busca por su `key`, que
// la API pone a las categorías de arranque; su id es distinto en cada persona.
export async function quickExpenseAction(raw: unknown): Promise<FinanceActionResult> {
  const parsed = quickExpenseSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }
  try {
    const records = await api.get<FinanceRecords>(`/finance/records?from=${parsed.data.occurredOn}`)
    const other = records.categories.find((category) => category.key === 'other')
    if (!other) return failure('Abre Finanzas una vez para crear tus categorías y vuelve a intentarlo.')
    return saveTransactionAction(null, { kind: 'expense', ...parsed.data, note: '', categoryId: other.id, cardId: null, savingId: null, debtId: null, repeatMonthly: false })
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar el gasto. Intenta de nuevo.')
  }
}

// Borra un movimiento. Va a la papelera: el aviso trae "Deshacer".
export async function deleteTransactionAction(transactionId: string): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(transactionId).success) return failure('No encontramos ese movimiento.')

  try {
    const result = await api.delete<{ id: string; undoToken: string }>(`/finance/transactions/${transactionId}`)
    refresh()
    return { ok: true, id: transactionId, undoToken: result.undoToken }
  } catch (error) {
    return apiFailure(error, 'No pudimos borrar el movimiento. Intenta de nuevo.')
  }
}

// "Deshacer" de cualquier borrado de Finanzas (movimientos, ahorros, deudas, membresías, tarjetas, categorías)
// y de "Usar lo real": la API da un token que trae codificado qué restaurar (finance-undo.ts, en la API) y
// aquí solo se le devuelve.
export async function undoFinanceAction(token: string): Promise<FinanceActionResult> {
  if (!financeUndoTokenSchema.safeParse(token).success) return failure('Ya no se puede deshacer.')

  try {
    await api.post('/finance/undo', { token })
    refresh()
    return { ok: true }
  } catch (error) {
    return apiFailure(error, 'Ya no se puede deshacer.')
  }
}

// "Corregir lo que te queda": la persona dice cuánto tiene de verdad y la diferencia se anota como un movimiento
// de ajuste, que no cuenta en ingresos, gastos ni presupuesto. Nada se borra ni se pisa: es un movimiento
// más, que se puede editar o borrar. Cae hoy si es la quincena en curso, o el último día si es una pasada.
export async function adjustLeftAction(period: string, realCents: unknown): Promise<{ ok: true; diffCents: number } | { ok: false; message: string }> {
  const real = z.number().int().min(0).max(MAX_AMOUNT_CENTS).safeParse(realCents)
  if (!financePeriodSchema.safeParse(period).success || !real.success) return { ok: false, message: 'Escribe cuánto te queda, por ejemplo 1500.' }
  try {
    const summary = await getFinanceSummary(period)
    const diffCents = real.data - summary.totals.leftCents
    if (diffCents === 0) return { ok: true, diffCents }

    const { today, current } = await getFinancePeriod(period)
    const saved = await saveTransactionAction(null, {
      // Un ajuste solo mueve "Te queda": no es ingreso ni gasto.
      kind: diffCents > 0 ? 'adjustment_in' : 'adjustment_out',
      amountCents: Math.abs(diffCents),
      concept: 'Ajuste',
      note: 'Corrección de lo que queda',
      occurredOn: period === current ? today : periodRange(period).to,
      categoryId: null,
      cardId: null,
      savingId: null,
      debtId: null,
      repeatMonthly: false,
    })
    if (!saved.ok) return { ok: false, message: saved.message ?? 'No pudimos guardar el ajuste.' }
    return { ok: true, diffCents }
  } catch {
    return { ok: false, message: 'No pudimos corregir. Intenta de nuevo.' }
  }
}

// Efectivo: "esto es lo que traigo". No anota ningún movimiento ni mueve "Te queda".
export async function setCashBalanceAction(raw: unknown): Promise<FinanceActionResult> {
  const parsed = cashBalanceSchema.safeParse({ balanceCents: raw })
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }
  try {
    await api.put('/finance/cash', parsed.data)
    refresh()
    return { ok: true }
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar tu efectivo. Intenta de nuevo.')
  }
}

// "Limpiar quincena": manda a la papelera los MOVIMIENTOS de una quincena (decisión #68). No devuelve un token de
// Deshacer: se recupera pieza por pieza desde la Papelera. Ahorros, deudas, membresías, tarjetas y categorías se
// quedan. La quincena se vuelve a validar aquí (una Server Action es un endpoint público) y otra vez en la API.
export async function clearFinanceAction(period: string, parts?: ClearFinancePart[]): Promise<{ ok: true; total: number; adjusted: boolean } | { ok: false; message: string }> {
  if (!financePeriodSchema.safeParse(period).success) return { ok: false, message: 'No encontramos esa quincena.' }
  try {
    const result = await api.post<{ transactions: number; adjusted?: boolean }>('/finance/clear', { confirm: true, period, parts })
    refresh()
    revalidatePath('/papelera')
    return { ok: true, total: result.transactions, adjusted: result.adjusted ?? false }
  } catch (error) {
    const failed = apiFailure(error, 'No pudimos limpiar la quincena. Intenta de nuevo.')
    return { ok: false, message: failed.ok ? 'No pudimos limpiar la quincena. Intenta de nuevo.' : (failed.message ?? 'No pudimos limpiar la quincena.') }
  }
}
