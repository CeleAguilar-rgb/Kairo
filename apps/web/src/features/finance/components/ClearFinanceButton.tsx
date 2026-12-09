'use client'

import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/Button'
import { LineIcon } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'

import { FINANCE_ICON } from '../finance-meta'
import { clearFinanceAction } from '../transaction-actions'

// "Limpiar finanzas": un botón discreto en la cabecera y un diálogo que dice qué se va y adónde. Todo va a la
// papelera (regla 11 de CLAUDE.md), no se borra de verdad.
export function ClearFinanceButton() {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function handleClear() {
    startTransition(async () => {
      const result = await clearFinanceAction()
      if (!result.ok) {
        toast.show({ message: result.message, icon: 'info' })
        return
      }
      toast.show({
        message: result.total === 0 ? 'Finanzas ya estaba vacío' : 'Finanzas quedó limpio. Lo anterior está en la papelera',
        icon: 'trash',
      })
      setOpen(false)
    })
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <LineIcon d={FINANCE_ICON.trash} size={14} strokeWidth={2.2} />
        Limpiar finanzas
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        tone="danger"
        icon={<LineIcon d={FINANCE_ICON.trash} size={22} />}
        title="¿Limpiar todas tus finanzas?"
        description="Tus movimientos, ahorros, deudas, membresías y tarjetas se van a la papelera, desde donde puedes recuperarlos uno por uno. Tus categorías y avisos de presupuesto se quedan."
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={handleClear} disabled={pending}>
              Limpiar finanzas
            </Button>
          </>
        }
      />
    </>
  )
}
