import { Suspense } from 'react'

import { PageHeading } from '@/components/layout/PageHeading'
import responsive from '@/components/ui/responsive.module.css'
import type { IsoDate } from '@/lib/dates'

import type { PeriodKey } from '../types'

import { ClearFinanceButton } from './ClearFinanceButton'
import { FinanceMonthBar } from './FinanceMonthBar'
import { FinanceTabs } from './FinanceTabs'
import styles from './FinanceHeader.module.css'

type FinanceHeaderProps = {
  today: IsoDate
  current: PeriodKey
  oldest: PeriodKey
}

// La cabecera común de las cinco partes de Finanzas: el título a mano con su garabato y las pestañas. Vive en el
// layout, así que al cambiar de pestaña no se vuelve a animar (igual que la de Día a día y la de un proyecto).
// En el teléfono el selector de mes va bajo el título (FinanceMonthBar).
export function FinanceHeader({ today, current, oldest }: FinanceHeaderProps) {
  return (
    <header className={styles.hero}>
      <PageHeading title="Finanzas" squiggleWidth={200}>
        <Suspense fallback={null}>
          <FinanceMonthBar today={today} current={current} oldest={oldest} />
        </Suspense>
      </PageHeading>
      <FinanceTabs />
      {/* Escritorio: el botón vive en la barra de Movimientos, junto a "Movimiento". Teléfono: esa barra no se ve. */}
      <div className={[responsive.phoneOnly, styles.phoneClear].join(' ')}>
        <ClearFinanceButton today={today} />
      </div>
    </header>
  )
}
