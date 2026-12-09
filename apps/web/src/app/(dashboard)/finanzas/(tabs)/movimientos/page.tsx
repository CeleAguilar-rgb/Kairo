import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { MovementsView } from '@/features/finance'
import { getFinancePeriod, getMovements } from '@/features/finance/api'
import { periodHrefs } from '@/features/finance/finance-utils'
import { getMe } from '@/lib/account/api'

export const metadata: Metadata = { title: 'Movimientos' }

type PageProps = { searchParams: Promise<{ quincena?: string; nuevo?: string }> }

const BASE = '/finanzas/movimientos'

// Finanzas → Movimientos: los de la quincena en curso o una de las 11 anteriores (`?quincena=AAAA-MM-1` o `-2`). `?nuevo=1` abre el panel
// de movimiento nuevo (el botón "Movimiento" del Resumen lleva aquí).
export default async function FinanceMovementsPage({ searchParams }: PageProps) {
  const me = await getMe()
  if (!me) redirect('/bienvenida')

  const { quincena, nuevo } = await searchParams
  const [{ period, current, oldest, today }, view] = await Promise.all([getFinancePeriod(quincena), getMovements(quincena)])
  const { prevHref, nextHref } = periodHrefs(BASE, period, current, oldest)

  return <MovementsView key={period} view={view} today={today} prevHref={prevHref} nextHref={nextHref} openNew={nuevo === '1'} />
}
