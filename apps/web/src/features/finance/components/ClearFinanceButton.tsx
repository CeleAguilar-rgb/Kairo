'use client'

import { CLEAR_FINANCE_PARTS, type ClearFinancePart } from '@kairo/shared'
import { usePathname, useSearchParams } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/Button'
import { LineIcon } from '@/components/ui/Card'
import { Checkbox } from '@/components/ui/Checkbox'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { IsoDate } from '@/lib/dates'

import { FINANCE_ICON } from '../finance-meta'
import { clampPeriod, periodDays, periodTitle } from '../finance-utils'
import { clearFinanceAction } from '../transaction-actions'

import styles from './ClearFinanceButton.module.css'

const PART_LABEL: Record<ClearFinancePart, string> = { income: 'Ingresos', expense: 'Gastos', saving_debt: 'Ahorros y pagos de deuda', left: 'Dejar "Te queda" en $0' }

// Las partes de Finanzas que se ven por quincena: solo ahí tiene sentido limpiar "esta quincena".
const PERIOD_TABS = ['/finanzas', '/finanzas/movimientos']

// "Limpiar quincena": un botón discreto en la cabecera y un diálogo que dice qué se va y adónde. Solo manda a la
// papelera los MOVIMIENTOS de la quincena que se está viendo (regla 11 de CLAUDE.md: no se borra de verdad).
// Ahorros, deudas, membresías, tarjetas y categorías no se tocan. Lee la quincena de la dirección, con las mismas
// reglas que usan las páginas (clampPeriod).
export function ClearFinanceButton({ today }: { today: IsoDate }) {
  const toast = useToast()
  const pathname = usePathname()
  const params = useSearchParams()
  const [open, setOpen] = useState(false)
  // Qué se limpia: de entrada, todo.
  const [parts, setParts] = useState<ClearFinancePart[]>([...CLEAR_FINANCE_PARTS])
  const [pending, startTransition] = useTransition()
  if (!PERIOD_TABS.includes(pathname)) return null

  const period = clampPeriod(params.get('quincena') ?? undefined, today)

  const togglePart = (part: ClearFinancePart) => setParts((current) => (current.includes(part) ? current.filter((item) => item !== part) : [...current, part]))

  function handleClear() {
    startTransition(async () => {
      const result = await clearFinanceAction(period, parts)
      if (!result.ok) {
        toast.show({ message: result.message, icon: 'info' })
        return
      }
      toast.show({
        message: result.total === 0 && !result.adjusted ? 'Esa quincena ya estaba vacía' : result.total === 0 ? 'Listo, "Te queda" está en $0' : 'Quincena limpia. Los movimientos están en la papelera',
        icon: 'trash',
      })
      setOpen(false)
    })
  }

  return (
    <>
      <Button variant="danger" iconOnly aria-label="Limpiar quincena" title="Limpiar quincena" onClick={() => {
        setParts([...CLEAR_FINANCE_PARTS])
        setOpen(true)
      }}>
        <LineIcon d={FINANCE_ICON.trash} size={18} strokeWidth={2.2} />
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        icon={<LineIcon d={FINANCE_ICON.trash} size={22} />}
        title={`¿Limpiar la ${periodTitle(period)}?`}
        description={`Lo que marques, del ${periodDays(period)}, se va a la papelera, desde donde puedes recuperarlo uno por uno. Tus metas de ahorro, deudas, membresías, tarjetas y categorías se quedan.`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={handleClear} disabled={pending || parts.length === 0}>
              Limpiar quincena
            </Button>
          </>
        }
      >
        <ul className={styles.parts}>
          {CLEAR_FINANCE_PARTS.map((part) => (
            <li key={part} className={styles.part}>
              <Checkbox checked={parts.includes(part)} onToggle={() => togglePart(part)} label={PART_LABEL[part]} />
              <span>{PART_LABEL[part]}</span>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  )
}
