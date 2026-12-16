'use client'

import { periodOf, periodRange } from '@kairo/shared'
import { motion } from 'motion/react'

import { Card, CardHeader, CardLink, LineIcon } from '@/components/ui/Card'
import { dayOfMonth, diffDays, formatMonthShort, type IsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { fadeUp, staggerList } from '@/lib/motion'

import { cardLabel } from '../finance-utils'
import type { BudgetRow, CardDebt, Membership } from '../types'

import styles from './PaymentsCard.module.css'

// Un cobro dentro de estos días se marca oscuro ("ya viene").
const SOON_DAYS = 3

// "Próximos pagos" de Inicio (Main.dc.html): las membresías que se cobran en lo que queda de la quincena.
export function PaymentsCard({ payments, budgets, cardPayments, today }: { payments: Membership[]; budgets: BudgetRow[]; cardPayments: CardDebt[]; today: IsoDate }) {
  const lastDay = periodRange(periodOf(today)).to
  // Las membresías y los pagos de tarjeta de la quincena, juntos y por fecha. De una tarjeta se paga su mensualidad
  // (o lo que falte, si es menos).
  const rows = [
    ...payments.map((payment) => ({ id: payment.id, name: payment.name, on: payment.nextChargeOn, amountCents: payment.amountCents, currency: payment.currency, detail: payment.card ? cardLabel(payment.card) : null })),
    ...cardPayments.flatMap((debt) =>
      debt.dueOn && (debt.paymentCents ?? debt.monthlyPaymentCents)
        ? [{ id: debt.debtId, name: `Pagar ${debt.name}`, on: debt.dueOn, amountCents: Math.min(debt.paymentCents ?? debt.monthlyPaymentCents ?? 0, debt.owedCents), currency: 'MXN', detail: `Debes ${formatMoney(debt.owedCents)}` }]
        : [],
    ),
  ]
    .filter((row) => row.on <= lastDay)
    .sort((a, b) => a.on.localeCompare(b.on))

  return (
    <Card as="section" className={styles.card} aria-labelledby="home-payments">
      <CardHeader
        id="home-payments"
        title="Próximos pagos"
        iconTone="warm"
        icon={<LineIcon d={['M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M3 10h18M7 15h3']} />}
        action={<CardLink href="/finanzas/membresias">Ver membresías</CardLink>}
      />
      {rows.length === 0 ? (
        <p className={styles.empty}>No hay más cobros en esta quincena.</p>
      ) : (
        <motion.ul className={styles.list} variants={staggerList(0.06, 0.1)} initial="hidden" animate="show">
          {rows.map((payment) => {
            const soon = diffDays(today, payment.on) <= SOON_DAYS
            return (
              <motion.li key={payment.id} className={styles.row} variants={fadeUp} whileHover={{ x: 3 }}>
                <span className={[styles.date, soon ? styles.dateSoon : null].filter(Boolean).join(' ')}>
                  <span className={styles.dateDay}>{dayOfMonth(payment.on)}</span>
                  <span className={styles.dateMonth}>{formatMonthShort(payment.on)}</span>
                </span>
                <div className={styles.text}>
                  <span className={styles.name}>{payment.name}</span>
                  {payment.detail ? (
                    <span className={styles.cardInfo}>
                      <LineIcon d={['M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M3 10h18']} size={14} strokeWidth={2} />
                      {payment.detail}
                    </span>
                  ) : null}
                </div>
                <span className={styles.amount}>{formatMoney(payment.amountCents, payment.currency)}</span>
              </motion.li>
            )
          })}
        </motion.ul>
      )}
      {budgets.length > 0 ? (
        <div className={styles.budgets}>
          <h3 className={styles.budgetsTitle}>Te queda esta quincena</h3>
          <ul className={styles.budgetList}>
            {budgets.map((row) => {
              const left = (row.limitCents ?? 0) - row.spentCents
              return (
                <li key={row.category.id} className={styles.budget}>
                  <span>{row.category.name}</span>
                  <span className={left < 0 ? styles.over : styles.amount}>{left < 0 ? `Te pasaste ${formatMoney(-left)}` : formatMoney(left)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </Card>
  )
}
