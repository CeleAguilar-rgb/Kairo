'use client'

import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { LineIcon } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { audioReady, playSound, unlockAudio } from '@/lib/sound'

import { markNotificationReadAction } from '../notification-actions'
import type { NotificationItem } from '../types'

import styles from './ReminderAlarm.module.css'

// Lo máximo que un recordatorio se queda sonando si nadie lo apaga.
const RING_MAX_MS = 20 * 60 * 1000
// Cada cuánto se repite el sonido, y cada cuánto se revisa si ya se cumplieron los 20 minutos.
const CHIME_EVERY_MS = 4_000

const nothing = () => undefined

// El recordatorio que ya toca, en medio de la pantalla y sonando. Solo se quita con el botón (que lo marca como
// leído) o a los 20 minutos de haber llegado: ni Esc ni tocar fuera lo cierran. Sale de los avisos sin leer, así que
// recargar la página no lo apaga.
export function ReminderAlarm({ items }: { items: NotificationItem[] }) {
  const [now, setNow] = useState(0)
  const [dismissed, setDismissed] = useState<string[]>([])
  const [muted, setMuted] = useState(false)

  const ringing = items.filter(
    (item) => item.sourceType === 'reminder' && !item.readAt && !dismissed.includes(item.id) && now - Date.parse(item.createdAt) < RING_MAX_MS,
  )
  const isRinging = ringing.length > 0

  // El navegador solo deja sonar después de que la persona toca algo en la página: con el primer toque o tecla queda
  // listo el audio.
  const unlock = useCallback(() => {
    void unlockAudio().then((ready) => setMuted(!ready))
  }, [])

  useEffect(() => {
    document.addEventListener('pointerdown', unlock)
    document.addEventListener('keydown', unlock)
    return () => {
      document.removeEventListener('pointerdown', unlock)
      document.removeEventListener('keydown', unlock)
    }
  }, [unlock])

  // La hora de ahora, al llegar avisos nuevos y cada pocos segundos.
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, CHIME_EVERY_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [items])

  useEffect(() => {
    if (!isRinging) return
    const play = () => {
      setMuted(!audioReady())
      playSound('alarm')
    }
    const first = setTimeout(play, 0)
    const timer = setInterval(play, CHIME_EVERY_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [isRinging])

  function dismiss() {
    const ids = ringing.map((item) => item.id)
    setDismissed((current) => [...current, ...ids])
    // Marcado como leído no vuelve a sonar aquí ni en otro aparato.
    for (const id of ids) void markNotificationReadAction(id)
  }

  return (
    <Modal
      open={isRinging}
      onClose={nothing}
      title={ringing.length > 1 ? 'Tienes recordatorios' : 'Recordatorio'}
      icon={<LineIcon d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" size={24} />}
      actions={<Button onClick={dismiss}>Entendido</Button>}
    >
      <ul className={styles.list}>
        {ringing.map((item) => (
          <li key={item.id} className={styles.item}>
            {item.title}
          </li>
        ))}
      </ul>
      {muted ? <p className={styles.hint}>¿No suena? Toca la pantalla para activar el sonido.</p> : null}
    </Modal>
  )
}
