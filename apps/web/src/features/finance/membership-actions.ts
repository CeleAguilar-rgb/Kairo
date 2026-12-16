'use server'

import { cardCreditSchema, cardSchema, financeIdSchema, membershipChargeSchema, membershipPaySchema, membershipSchema } from '@kairo/shared'
import { revalidatePath } from 'next/cache'

import { api } from '@/lib/api-client'
import { fieldErrors } from '@/lib/form-errors'

import { apiFailure } from './action-errors'
import { failure, type FinanceActionResult } from './action-result'
import type { MembershipRecord, PaymentCard } from './types'

// Las acciones de Membresías y tarjetas. Las membresías de las que se cobra salen en "Próximos pagos" de
// Inicio y en la Agenda: por eso todo se revalida.

function refresh() {
  revalidatePath('/finanzas', 'layout')
  revalidatePath('/')
  revalidatePath('/agenda')
}

// Crea una membresía (membershipId null) o edita una existente (incluida pausarla o retomarla). El próximo cobro
// no se guarda: se calcula al leer con el día de cobro.
export async function saveMembershipAction(membershipId: string | null, raw: unknown): Promise<FinanceActionResult> {
  if (membershipId !== null && !financeIdSchema.safeParse(membershipId).success) return failure('No encontramos esa membresía.')
  const parsed = membershipSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }

  try {
    const record =
      membershipId === null
        ? await api.post<MembershipRecord>('/finance/memberships', parsed.data)
        : await api.patch<MembershipRecord>(`/finance/memberships/${membershipId}`, parsed.data)
    refresh()
    return { ok: true, id: record.id }
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar la membresía. Intenta de nuevo.')
  }
}

// Marca cómo quedó un cobro. Marcarlo pagado anota el gasto; quitarlo lo manda a la papelera.
export async function setChargeStatusAction(chargeId: string, raw: unknown): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(chargeId).success) return failure('No encontramos ese cobro.')
  const parsed = membershipChargeSchema.safeParse({ status: raw })
  if (!parsed.success) return failure('Elige un estado.')

  try {
    await api.patch(`/finance/membership-charges/${chargeId}`, parsed.data)
    refresh()
    revalidatePath('/papelera')
    return { ok: true, id: chargeId }
  } catch (error) {
    return apiFailure(error, 'No pudimos cambiar el estado. Intenta de nuevo.')
  }
}

// "Ya la pagué": paga el próximo cobro antes de su día. Devuelve el id del cobro, para poder deshacerlo.
export async function payMembershipAction(membershipId: string, dueOn: string): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(membershipId).success) return failure('No encontramos esa membresía.')
  const parsed = membershipPaySchema.safeParse({ dueOn })
  if (!parsed.success) return failure('No encontramos ese cobro.')

  try {
    const result = await api.post<{ id: string }>(`/finance/memberships/${membershipId}/pay`, parsed.data)
    refresh()
    return { ok: true, id: result.id }
  } catch (error) {
    return apiFailure(error, 'No pudimos anotar el pago. Intenta de nuevo.')
  }
}

// Lo que se debe hoy en una tarjeta de crédito y cuánto se paga al mes.
export async function setCardCreditAction(cardId: string, raw: unknown): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(cardId).success) return failure('No encontramos esa tarjeta.')
  const parsed = cardCreditSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }

  try {
    await api.put(`/finance/cards/${cardId}/credit`, parsed.data)
    refresh()
    return { ok: true, id: cardId }
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar la deuda de la tarjeta. Intenta de nuevo.')
  }
}

// Borra una membresía. Va a la papelera: el aviso trae "Deshacer".
export async function deleteMembershipAction(membershipId: string): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(membershipId).success) return failure('No encontramos esa membresía.')

  try {
    const result = await api.delete<{ id: string; undoToken: string }>(`/finance/memberships/${membershipId}`)
    refresh()
    return { ok: true, id: membershipId, undoToken: result.undoToken }
  } catch (error) {
    return apiFailure(error, 'No pudimos borrar la membresía. Intenta de nuevo.')
  }
}

// Crea una tarjeta o cuenta. Solo alias y últimos 4 dígitos (regla 9 de CLAUDE.md): el efectivo no lleva números.
// La API vuelve a validarlo, y la base misma rechaza cualquier `last4` que no sean 4 dígitos.
export async function createCardAction(raw: unknown): Promise<FinanceActionResult> {
  const parsed = cardSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error.issues) }

  try {
    const card = await api.post<PaymentCard>('/finance/cards', parsed.data)
    refresh()
    return { ok: true, id: card.id }
  } catch (error) {
    return apiFailure(error, 'No pudimos guardar la tarjeta. Intenta de nuevo.')
  }
}

// Borra una tarjeta junto con sus membresías (la pantalla ya las mostró en la confirmación). Los movimientos
// pasados se quedan y siguen diciendo con cuál se pagaron. Va a la papelera: "Deshacer" devuelve las dos cosas.
export async function deleteCardAction(cardId: string): Promise<FinanceActionResult> {
  if (!financeIdSchema.safeParse(cardId).success) return failure('No encontramos esa tarjeta.')

  try {
    const result = await api.delete<{ id: string; undoToken: string }>(`/finance/cards/${cardId}`)
    refresh()
    return { ok: true, id: cardId, undoToken: result.undoToken }
  } catch (error) {
    return apiFailure(error, 'No pudimos borrar la tarjeta. Intenta de nuevo.')
  }
}
