'use client'

import { usePathname, useSearchParams } from 'next/navigation'

import responsive from '@/components/ui/responsive.module.css'
import type { IsoDate } from '@/lib/dates'

import { clampPeriod, periodHrefs } from '../finance-utils'
import type { PeriodKey } from '../types'

import { MonthSwitcher } from './MonthSwitcher'

// Las partes de Finanzas donde la quincena importa; las demás no tienen selector.
const MONTH_TABS = ['/finanzas', '/finanzas/movimientos']

type FinanceMonthBarProps = {
  today: IsoDate
  current: PeriodKey
  oldest: PeriodKey
}

// El selector de quincena en el teléfono: va en el renglón bajo el título (como el subtítulo de las otras pantallas) y
// no en una fila propia bajo las pestañas, así el menú de Finanzas queda en una sola fila. La quincena sigue viviendo en
// la dirección (`?quincena=…`); aquí se lee con las mismas reglas que usa la página (clampPeriod). En escritorio no se
// ve: ahí el selector está en la franja bajo las pestañas (FinanceToolbar).
export function FinanceMonthBar({ today, current, oldest }: FinanceMonthBarProps) {
  const pathname = usePathname()
  const params = useSearchParams()
  if (!MONTH_TABS.includes(pathname)) return null

  const period = clampPeriod(params.get('quincena') ?? undefined, today)
  const { prevHref, nextHref } = periodHrefs(pathname, period, current, oldest)

  return (
    <div className={responsive.phoneOnly}>
      <MonthSwitcher period={period} prevHref={prevHref} nextHref={nextHref} />
    </div>
  )
}
