import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { CashView } from '@/features/finance'
import { getCash } from '@/features/finance/api'
import { getMe } from '@/lib/account/api'

export const metadata: Metadata = { title: 'Efectivo' }

// Finanzas → Efectivo: cuánto traes en la mano y lo que se ha movido en efectivo.
export default async function FinanceCashPage() {
  const me = await getMe()
  if (!me) redirect('/bienvenida')

  const { view, today } = await getCash()
  return <CashView view={view} today={today} />
}
