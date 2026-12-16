'use client'

import { transactionSchema } from '@kairo/shared'
import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import type { IsoDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { cardLabel, moneyInputText, parseMoneyInput } from '../finance-utils'
import { saveTransactionAction, setCashBalanceAction } from '../transaction-actions'
import type { CashView as CashData } from '../types'

import form from './CardCreditModal.module.css'
import styles from './CashView.module.css'
import { MovementRow } from './MovementRow'

type Action = 'set' | 'withdraw' | 'deposit'

const TITLE: Record<Action, string> = { set: '¿Cuánto traes en efectivo?', withdraw: 'Saqué efectivo', deposit: 'Deposité efectivo' }
const DESCRIPTION: Record<Action, string> = {
  set: 'Cuenta lo que tienes en la mano y escríbelo. No se anota como ingreso ni como gasto, y no cambia tu “Te queda”.',
  withdraw: 'Pasa de tu cuenta a tu cartera. No cuenta como gasto: sigue siendo tu dinero.',
  deposit: 'Pasa de tu cartera a tu cuenta. No cuenta como ingreso: ya era tu dinero.',
}

// Finanzas → Efectivo: cuánto traes en la mano, pasar dinero entre la cartera y una cuenta, y lo que se ha movido
// en efectivo. "Te queda" sigue siendo todo junto; esto dice qué parte está en efectivo.
export function CashView({ view, today }: { view: CashData; today: IsoDate }) {
  const [action, setAction] = useState<Action | null>(null)
  const ready = view.balanceCents !== null

  return (
    <>
      <Card as="section" className={styles.card} aria-labelledby="cash-title">
        <h2 id="cash-title" className={styles.title}>
          {ready ? 'Traes en efectivo' : 'Tu efectivo'}
        </h2>
        {ready ? (
          <p className={styles.amount}>{formatMoney(view.balanceCents ?? 0)}</p>
        ) : (
          <p className={styles.hint}>Dinos con cuánto empiezas y aquí vas viendo cuánto traes.</p>
        )}
        <div className={styles.actions}>
          {ready ? (
            <>
              <Button onClick={() => setAction('withdraw')}>Saqué efectivo</Button>
              <Button variant="ghost" onClick={() => setAction('deposit')}>
                Deposité
              </Button>
              <Button variant="ghost" onClick={() => setAction('set')}>
                Corregir
              </Button>
            </>
          ) : (
            <Button onClick={() => setAction('set')}>Poner cuánto traigo</Button>
          )}
        </div>
      </Card>

      {ready ? (
        <Card as="section" className={styles.card} aria-labelledby="cash-moves">
          <h2 id="cash-moves" className={styles.title}>
            Movimientos en efectivo
          </h2>
          {view.transactions.length > 0 ? (
            <div>
              {view.transactions.map((transaction) => (
                <MovementRow key={transaction.id} transaction={transaction} lookup={view.lookup} today={today} />
              ))}
            </div>
          ) : (
            <p className={styles.hint}>Aquí sale lo que pagues o te paguen en efectivo. Al anotar un movimiento, elige “Efectivo” como cuenta.</p>
          )}
        </Card>
      ) : null}

      <Modal open={action !== null} onClose={() => setAction(null)} title={action ? TITLE[action] : ''} description={action ? DESCRIPTION[action] : null} actions={null}>
        {action ? <CashForm key={action} action={action} view={view} today={today} onClose={() => setAction(null)} /> : null}
      </Modal>
    </>
  )
}

function CashForm({ action, view, today, onClose }: { action: Action; view: CashData; today: IsoDate; onClose: () => void }) {
  const toast = useToast()
  const [pending, startTransition] = useTransition()
  const [amount, setAmount] = useState(action === 'set' && view.balanceCents !== null && view.balanceCents >= 0 ? moneyInputText(view.balanceCents) : '')
  const [accountId, setAccountId] = useState(view.debitCards[0]?.id ?? '')
  const [error, setError] = useState('')

  if (action !== 'set' && view.debitCards.length === 0) {
    return (
      <div className={form.form}>
        <p className={styles.hint}>Primero agrega tu tarjeta de débito en Finanzas → Membresías, para saber de qué cuenta se mueve el dinero.</p>
        <div className={form.actions}>
          <Button onClick={onClose}>Entendido</Button>
        </div>
      </div>
    )
  }

  function save() {
    const cents = parseMoneyInput(amount)
    if (cents === null || (action !== 'set' && cents === 0)) return setError('Escribe cuánto, por ejemplo 500.')
    startTransition(async () => {
      let result
      if (action === 'set') result = await setCashBalanceAction(cents)
      else {
        const parsed = transactionSchema.safeParse({
          kind: 'transfer',
          amountCents: cents,
          concept: action === 'withdraw' ? 'Saqué efectivo' : 'Deposité efectivo',
          note: '',
          occurredOn: today,
          categoryId: null,
          cardId: action === 'withdraw' ? accountId : view.cashCardId,
          savingId: null,
          debtId: null,
          repeatMonthly: false,
          toCardId: action === 'withdraw' ? view.cashCardId : accountId,
        })
        if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Revisa los datos.')
        result = await saveTransactionAction(null, parsed.data)
      }
      if (!result.ok) return setError(result.message ?? Object.values(result.errors)[0] ?? 'No se pudo guardar.')
      toast.show({ message: 'Listo, tu efectivo está al día.', icon: 'check' })
      onClose()
    })
  }

  return (
    <form
      className={form.form}
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      noValidate
    >
      <Input
        id="cash-amount"
        label={action === 'set' ? 'Traigo' : '¿Cuánto?'}
        value={amount}
        inputMode="decimal"
        autoComplete="off"
        autoFocus
        error={error || undefined}
        onChange={(event) => {
          setAmount(event.target.value)
          setError('')
        }}
      />
      {action !== 'set' ? (
        <Select id="cash-account" label={action === 'withdraw' ? '¿De qué cuenta?' : '¿A qué cuenta?'} value={accountId} onChange={(event) => setAccountId(event.target.value)} options={view.debitCards.map((card) => ({ value: card.id, label: cardLabel(card) }))} />
      ) : null}
      <div className={form.actions}>
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          Guardar
        </Button>
      </div>
    </form>
  )
}
