'use client'

import { createContext, useContext, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'

import { useToast } from '@/components/ui/Toast'
import { playSound } from '@/lib/sound'

import { recordFocusSessionAction } from './actions'
import type { FocusTask } from './types'
import { FOCUS_PRESETS } from './mock'
import { useFocusTimer } from './use-focus-timer'
import { FocusPlayer } from './components/FocusPlayer'

type FocusContextValue = {
  expanded: boolean
  setExpanded: (expanded: boolean) => void
  // El título de la tarea en la que se enfoca ("" si no hay ninguna).
  task: string
  cycleTask: () => void
  // Para que otro módulo (el botón "Pomodoro" del detalle de tarea o de un bloque de la rutina) abra el
  // reproductor ya enfocado en algo, sin importar sus archivos internos — solo este hook (docs/guides/modules.md).
  // Con `id` el tiempo se le guarda a esa tarea; sin él (un texto suelto) solo se guarda el tiempo.
  focusOnTask: (task: FocusTask) => void
  timer: ReturnType<typeof useFocusTimer>
  // Lo mínimo para dibujar el avance fuera del reproductor (el anillo alrededor del "+" en el teléfono):
  // si corre, qué fracción del tramo va (0 a 1) y si es trabajo o descanso.
  progress: { running: boolean; fraction: number; phase: 'work' | 'break' }
}

const FocusContext = createContext<FocusContextValue | null>(null)

export function useFocus() {
  const context = useContext(FocusContext)
  if (!context) throw new Error('useFocus() necesita estar dentro de <FocusProvider>.')
  return context
}

type FocusProviderProps = {
  children: ReactNode
  // Los pomodoros de trabajo que ya van hoy y las tareas en las que se puede enfocar, de la API (getFocusSetup).
  sessionsToday: number
  tasks: FocusTask[]
}

// El reproductor flotante como contexto: vive montado una sola vez en el
// layout del dashboard (sobrevive a cambiar de pantalla, igual que
// ToastProvider/DoodlesProvider) y expone useFocus() para que otros módulos
// — como el botón "Pomodoro" de Tareas — puedan abrirlo y enfocarlo en algo.
// Cada tramo que termina (trabajo o descanso) se guarda en la API.
export function FocusProvider({ children, sessionsToday, tasks }: FocusProviderProps) {
  const toast = useToast()
  const timer = useFocusTimer(sessionsToday)
  const [expanded, setExpanded] = useState(false)
  const [taskIndex, setTaskIndex] = useState(0)
  const [custom, setCustom] = useState<FocusTask | null>(null)

  const current = custom ?? tasks[taskIndex] ?? null

  // Guardar el tramo que acaba de terminar, con la tarea de ese momento. useEffectEvent: el efecto depende solo de
  // que terminó uno nuevo (`seq`) y no se vuelve a disparar al cambiar de tarea.
  const save = useEffectEvent((done: NonNullable<typeof timer.state.lastCompleted>) => {
    void recordFocusSessionAction({ kind: done.kind, startedAt: done.startedAt, minutes: done.minutes, taskId: current?.id ?? null }).then((result) => {
      if (!result.ok) toast.show({ message: result.message, icon: 'info' })
    })
  })
  const completed = timer.state.lastCompleted
  useEffect(() => {
    if (!completed) return
    playSound('pomodoro')
    save(completed)
  }, [completed])

  const preset = FOCUS_PRESETS[timer.state.presetIndex]
  const phaseSeconds = (timer.state.phase === 'work' ? preset.workMinutes : preset.breakMinutes) * 60
  const fraction = phaseSeconds === 0 ? 0 : 1 - timer.state.secondsLeft / phaseSeconds
  const running = timer.state.running
  const phase = timer.state.phase

  const api = useMemo<FocusContextValue>(
    () => ({
      expanded,
      setExpanded,
      task: current?.title ?? '',
      cycleTask: () => {
        setCustom(null)
        setTaskIndex((index) => (tasks.length === 0 ? 0 : (index + 1) % tasks.length))
      },
      focusOnTask: (task) => {
        setCustom(task)
        setExpanded(true)
      },
      timer,
      progress: { running, fraction, phase },
    }),
    [expanded, current, tasks.length, timer, running, fraction, phase],
  )

  return (
    <FocusContext.Provider value={api}>
      {children}
      <FocusPlayer />
    </FocusContext.Provider>
  )
}
