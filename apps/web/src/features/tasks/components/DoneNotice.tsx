'use client'

import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { LineIcon } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'

import styles from './DoneNotice.module.css'

// Desde cuántas hechas aparece el aviso, y cuánto se calla después de "Ahora no".
const THRESHOLD = 10
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000
const SNOOZE_KEY = 'kairo.tasks.done-notice-until'

// "Ya llevas N tareas hechas": un aviso en Tareas con la opción de mandarlas todas a la papelera. "Ahora no" lo
// esconde una semana en este navegador.
export function DoneNotice({ done, pending, onClear }: { done: number; pending: boolean; onClear: () => void }) {
  // Empieza escondido: lo guardado en el navegador solo se puede leer ya montado.
  const [snoozed, setSnoozed] = useState(true)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage no existe en el servidor
    setSnoozed(Number(window.localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now())
  }, [])

  if (snoozed || done < THRESHOLD) return null

  return (
    <aside className={styles.notice} aria-label="Tareas hechas acumuladas">
      <LineIcon d="M5 12l5 5L20 7" size={22} strokeWidth={2.4} />
      <p className={styles.text}>
        <strong>Ya llevas {done} tareas hechas.</strong> Si quieres, puedes limpiarlas.
      </p>
      <Button
        variant="ghost"
        onClick={() => {
          window.localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS))
          setSnoozed(true)
        }}
      >
        Ahora no
      </Button>
      <Button onClick={() => setConfirming(true)} disabled={pending}>
        Borrar hechas
      </Button>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        tone="danger"
        icon={<LineIcon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" size={22} />}
        title={`¿Borrar las ${done} tareas hechas?`}
        description="Se van a la papelera, donde las puedes recuperar durante 30 días. También dejan de contar en el avance de sus proyectos."
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirming(false)
                onClear()
              }}
            >
              Borrar hechas
            </Button>
          </>
        }
      />
    </aside>
  )
}
