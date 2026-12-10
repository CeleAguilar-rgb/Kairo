import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AddButton } from '@/components/ui/AddButton'
import { ClearFinanceButton, FinanceToolbar, MonthSwitcher, SummaryView } from '@/features/finance'
import { getFinancePeriod, getFinanceSummary } from '@/features/finance/api'
import { periodHrefs } from '@/features/finance/finance-utils'
import { getMe } from '@/lib/account/api'

export const metadata: Metadata = { title: 'Finanzas' }

type PageProps = { searchParams: Promise<{ quincena?: string }> }

const BASE = '/finanzas'

// Finanzas → Resumen: la quincena en curso o una de las 11 anteriores (`?quincena=AAAA-MM-1` o `-2`). La de la dirección
// se valida y recorta como cualquier otra entrada; si no es una de esas doce, se muestra la actual.
export default async function FinanceSummaryPage({ searchParams }: PageProps) {
  const me = await getMe()
  if (!me) redirect('/bienvenida')

  const { quincena } = await searchParams
  const [{ period, current, oldest, today }, summary] = await Promise.all([getFinancePeriod(quincena), getFinanceSummary(quincena)])
  const { prevHref, nextHref } = periodHrefs(BASE, period, current, oldest)

  return (
    <>
      <FinanceToolbar
        desktopOnly
        action={
          <>
            <ClearFinanceButton today={today} />
            <AddButton href="/finanzas/movimientos?nuevo=1" label="Movimiento" />
          </>
        }
      >
        <MonthSwitcher period={period} prevHref={prevHref} nextHref={nextHref} />
      </FinanceToolbar>

      <SummaryView summary={summary} today={today} />
    </>
  )
}
