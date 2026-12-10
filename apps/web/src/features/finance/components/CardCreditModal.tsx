'use client'

import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'

import { moneyInputText, parseMoneyInput } from '../finance-utils'
import { setCardCreditAction } from '../membership-actions'

import styles from './CardCreditModal.module.css'

// owedCents null = la tarjeta todavía no lleva deuda.
export type CardCreditTarget = { cardId: string; name: string; owedCents: number | null; monthlyPaymentCents: number | null }

// "Lo que debes hoy y cuánto pagas al mes" de una tarjeta de crédito.
export function CardCreditModal({ target, onClose }: { target: CardCreditTarget | null; onClose: () => void }) {
  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title={target ? `Deuda de ${target.name}` : ''}
      actions={null}
      description="Desde que la guardes, lo que compres con esta tarjeta sube su deuda y no baja “Te queda” hasta que la pagues."
    >
      {target ? <CreditForm key={target.cardId} target={target} onClose={onClose} /> : null}
    </Modal>
  )
}

function CreditForm({ target, onClose }: { target: CardCreditTarget; onClose: () => void }) {
  const toast = useToast()
  const [pending, startTransition] = useTransition()
  const [owed, setOwed] = useState(target.owedCents === null ? '' : moneyInputText(target.owedCents))
  const [monthly, setMonthly] = useState(target.monthlyPaymentCents ? moneyInputText(target.monthlyPaymentCents) : '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function save() {
    const owedCents = parseMoneyInput(owed)
    const monthlyCents = monthly.trim() ? parseMoneyInput(monthly) : null
    if (owedCents === null) return setErrors({ owedCents: 'Escribe cuánto debes (puede ser 0).' })
    if (monthly.trim() && !monthlyCents) return setErrors({ monthlyPaymentCents: 'Escribe un monto, por ejemplo 500.' })
    startTransition(async () => {
      const result = await setCardCreditAction(target.cardId, { owedCents, monthlyPaymentCents: monthlyCents })
      if (!result.ok) {
        setErrors(result.errors)
        if (result.message) toast.show({ message: result.message, icon: 'info' })
        return
      }
      toast.show({ message: 'Deuda de la tarjeta guardada.', icon: 'check' })
      onClose()
    })
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      noValidate
    >
      <Input
        id="card-owed"
        label="Lo que debes hoy"
        value={owed}
        inputMode="decimal"
        autoComplete="off"
        autoFocus
        error={errors.owedCents}
        onChange={(event) => {
          setOwed(event.target.value)
          setErrors({})
        }}
      />
      <Input
        id="card-monthly"
        label="Cuánto pagas al mes (opcional)"
        value={monthly}
        inputMode="decimal"
        autoComplete="off"
        error={errors.monthlyPaymentCents}
        onChange={(event) => {
          setMonthly(event.target.value)
          setErrors({})
        }}
      />
      <div className={styles.actions}>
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
