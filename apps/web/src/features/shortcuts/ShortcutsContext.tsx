'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { useToast } from '@/components/ui/Toast'
import { useFocus } from '@/features/focus'
import { playSound } from '@/lib/sound'

import { NotificationsPanel } from './components/NotificationsPanel'
import { ReminderAlarm } from './components/ReminderAlarm'
import { QuickCapture } from './components/QuickCapture'
import { SearchPalette } from './components/SearchPalette'
import { listNotificationsAction } from './notification-actions'
import type { NotificationsPanelData } from './types'

// Cuál panel flotante está abierto (Atajos.dc.html): abrir uno cierra los otros. Además de los tres atajos, el
// menú del avatar y la bandeja de doodles del Topnav usan este mismo estado, así nunca hay dos menús a la vez.
export type ShortcutPanel = 'search' | 'notifications' | 'capture' | 'menu' | 'doodles'

type ShortcutsValue = {
  open: ShortcutPanel | null
  toggle: (panel: ShortcutPanel) => void
  close: () => void
  // Cuántos avisos faltan por leer (el punto de la campana).
  unread: number
}

const ShortcutsContext = createContext<ShortcutsValue | null>(null)

// Cada cuánto se revisan los avisos mientras Kairo está abierto: seguido, para que un recordatorio suene a su hora.
const NOTIFICATIONS_POLL_MS = 15_000

export function useShortcuts() {
  const value = useContext(ShortcutsContext)
  if (!value) throw new Error('useShortcuts necesita <ShortcutsProvider> (vive en el layout del dashboard).')
  return value
}

type ShortcutsProviderProps = {
  children: ReactNode
  timeZone: string
  // En modo demo no se guarda nada: la captura rápida lo avisa en vez de llamar a la API.
  demo: boolean
}

// Los atajos que viven en todas las pantallas: la búsqueda (lupa o Ctrl+K) y el "+" de captura rápida. Montado una
// sola vez en el layout del dashboard, igual que el reproductor de Enfoque. El panel de avisos se abre desde la
// campana del Topnav con este mismo `toggle`.
export function ShortcutsProvider({ children, timeZone, demo }: ShortcutsProviderProps) {
  const [open, setOpen] = useState<ShortcutPanel | null>(null)
  const [notifications, setNotifications] = useState<NotificationsPanelData | null>(null)
  const focus = useFocus()
  const setFocusExpanded = focus.setExpanded
  const focusExpanded = focus.expanded

  // Un solo panel flotante a la vez: si se abre el pomodoro (desde el reloj, el "+" o el detalle de una tarea),
  // el atajo que estuviera abierto se cierra. La otra dirección (abrir un atajo cierra el pomodoro) va en toggle.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (focusExpanded) setOpen(null)
  }, [focusExpanded])

  // Los avisos se piden al entrar, al abrir la campana, al volver a la pestaña y cada 15 segundos (también con la
  // pestaña atrás, para que la alarma suene): los crean las tareas programadas, no esta pantalla. Si falla, se queda lo
  // que había.
  // Los recordatorios salen con su alarma (ReminderAlarm). Cualquier otro aviso sin leer que no estaba en la carga
  // anterior sale como toast; la primera carga solo los anota, para que no salten todos juntos al entrar.
  const toast = useToast()
  const seen = useRef<Set<string> | null>(null)
  const refreshNotifications = useCallback(async () => {
    const result = await listNotificationsAction()
    if (!result.ok) return
    const previous = seen.current
    seen.current = new Set(result.data.items.map((item) => item.id))
    if (previous) {
      for (const item of result.data.items) {
        if (!item.readAt && !previous.has(item.id) && item.sourceType !== 'reminder') {
          toast.show({ message: item.title, icon: 'info' })
          playSound('notice')
        }
      }
    }
    setNotifications(result.data)
  }, [toast])

  useEffect(() => {
    // Al entrar: la carga llega después del primer render, el setState no es de este efecto.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshNotifications()
    function onVisible() {
      if (document.visibilityState === 'visible') void refreshNotifications()
    }
    const timer = setInterval(() => void refreshNotifications(), NOTIFICATIONS_POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshNotifications])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open === 'notifications') void refreshNotifications()
  }, [open, refreshNotifications])

  // Ctrl+K (Cmd+K en Mac) abre y cierra la búsqueda desde cualquier pantalla, también escribiendo en un campo.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((current) => (current === 'search' ? null : 'search'))
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // Estable: el panel lo usa en un efecto (clic afuera).
  const closePanel = useCallback(() => setOpen(null), [])
  const togglePanel = useCallback(
    (panel: ShortcutPanel) => {
      setFocusExpanded(false)
      setOpen((current) => (current === panel ? null : panel))
    },
    [setFocusExpanded],
  )

  const value = useMemo<ShortcutsValue>(
    () => ({ open, toggle: togglePanel, close: closePanel, unread: notifications?.unread ?? 0 }),
    [open, notifications, togglePanel, closePanel],
  )

  return (
    <ShortcutsContext.Provider value={value}>
      {children}
      {demo ? null : <ReminderAlarm items={notifications?.items ?? []} />}
      <SearchPalette open={open === 'search'} onClose={() => setOpen(null)} demo={demo} />
      <NotificationsPanel open={open === 'notifications'} onClose={closePanel} data={notifications} onChange={setNotifications} timeZone={timeZone} />
      <QuickCapture open={open === 'capture'} onToggle={() => togglePanel('capture')} onClose={() => setOpen(null)} timeZone={timeZone} demo={demo} />
    </ShortcutsContext.Provider>
  )
}
