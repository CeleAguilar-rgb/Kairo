'use client'

import { MEMBERSHIP_CHARGE_STATUSES, type MembershipChargeStatus } from '@kairo/shared'
import { useTransition } from 'react'

import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { dayOfMonth, formatMonthShort } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { setChargeStatusAction } from '../membership-actions'
import type { MembershipCharge } from '../types'

import styles from './ChargesList.module.css'

const LABEL: Record<MembershipChargeStatus, string> = { pending: 'Pendiente', paid: 'Pagada', unpaid: 'No pagada', cancelled: 'Cancelada' }

// Los cobros que ya llegaron, para marcar cómo quedó cada uno. Pagada o cancelada se tachan; solo la pagada cuenta
// como gasto.
export function ChargesList({ charges }: { charges: MembershipCharge[] }) {
  const toast = useToast()
  const [pending, startTransition] = useTransition()
  const waiting = charges.filter((charge) => charge.status === 'pending').length

  function change(charge: MembershipCharge, status: string) {
    startTransition(async () => {
      const result = await setChargeStatusAction(charge.id, status)
      if (!result.ok) toast.show({ message: result.message ?? 'No pudimos cambiar el estado.', icon: 'info' })
      else if (status === 'paid') toast.show({ message: `Anoté el gasto de ${charge.name}.`, icon: 'check' })
    })
  }

  return (
    <Card as="section" className={styles.card} aria-labelledby="fin-charges">
      <div className={styles.head}>
        <h2 id="fin-charges" className={styles.title}>
          Cobros
        </h2>
        <span className={styles.hint}>{waiting === 0 ? 'Nada pendiente' : `${waiting} ${waiting === 1 ? 'pendiente' : 'pendientes'}`}</span>
      </div>
      {charges.length === 0 ? (
        <p className={styles.hint}>Aquí aparece cada cobro el día que toca, para marcar si se pagó.</p>
      ) : (
        <ul className={styles.list}>
          {charges.map((charge) => {
            const crossed = charge.status === 'paid' || charge.status === 'cancelled'
            return (
              <li key={charge.id} className={styles.row}>
                <span className={styles.date}>
                  {dayOfMonth(charge.dueOn)} {formatMonthShort(charge.dueOn)}
                </span>
                <span className={[styles.name, crossed ? styles.crossed : null].filter(Boolean).join(' ')}>{charge.name}</span>
                <span className={styles.amount}>{formatMoney(charge.amountCents, charge.currency)}</span>
                <select
                  className={[styles.select, styles[charge.status]].join(' ')}
                  aria-label={`Estado del cobro de ${charge.name}, ${dayOfMonth(charge.dueOn)} ${formatMonthShort(charge.dueOn)}`}
                  value={charge.status}
                  disabled={pending}
                  onChange={(event) => change(charge, event.target.value)}
                >
                  {MEMBERSHIP_CHARGE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {LABEL[status]}
                    </option>
                  ))}
                </select>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
