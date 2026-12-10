'use client'

import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { formatMoney } from '@/lib/money'

import { moneyInputText, parseMoneyInput } from '../finance-utils'
import { adjustLeftAction } from '../transaction-actions'

import styles from './AdjustLeftButton.module.css'

// "Corregir" de la tarjeta "Te queda": la persona escribe cuánto tiene de verdad y la diferencia se guarda como un
// movimiento "Ajuste", que se puede editar o borrar en Movimientos.
export function AdjustLeftButton({ period, leftCents }: { period: string; leftCents: number }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const real = parseMoneyInput(text)
  const diff = real === null ? null : real - leftCents

  function save() {
    if (real === null) return setError('Escribe cuánto te queda, por ejemplo 1500.')
    startTransition(async () => {
      const result = await adjustLeftAction(period, real)
      if (!result.ok) return setError(result.message)
      toast.show({ message: result.diffCents === 0 ? 'Ya estaba así, no cambié nada.' : 'Listo, anoté el ajuste en Movimientos.', icon: 'check' })
      setOpen(false)
    })
  }

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => {
          setText(leftCents > 0 ? moneyInputText(leftCents) : '')
          setError('')
          setOpen(true)
        }}
      >
        Corregir
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="¿Cuánto te queda de verdad?"
        description="Escribe lo que tienes y anoto la diferencia como un ajuste. No cuenta como ingreso ni como gasto."
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              Guardar
            </Button>
          </>
        }
      >
        <Input
          id="adjust-left"
          label="Te queda"
          value={text}
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          error={error || undefined}
          hint={diff === null || diff === 0 ? undefined : `El ajuste ${diff > 0 ? 'suma' : 'resta'} ${formatMoney(Math.abs(diff))}.`}
          onChange={(event) => {
            setText(event.target.value)
            setError('')
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save()
          }}
        />
      </Modal>
    </>
  )
}
