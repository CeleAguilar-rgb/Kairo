import type { SearchKind } from '@kairo/shared'

import { periodOf } from '@kairo/shared'

import { formatDayMonth } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { SearchHit } from './types'

// El título de cada grupo de resultados (Atajos.dc.html agrupa por sección).
export const KIND_GROUP: Record<SearchKind, string> = {
  task: 'Tareas',
  project: 'Proyectos',
  event: 'Eventos',
  reminder: 'Recordatorios',
  goal: 'Metas',
  transaction: 'Finanzas',
  membership: 'Finanzas',
}

// El ícono de cada tipo (los trazos de IC en Atajos.dc.html).
export type HitTone = 'inverted' | 'accent' | 'accentStrong' | 'muted' | 'warm'
export const KIND_ICON: Record<SearchKind, { d: string; tone: HitTone }> = {
  task: { d: 'M4 4h16v16H4zM8.5 12l2.5 2.5 4.5-5', tone: 'inverted' },
  project: { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z', tone: 'muted' },
  event: { d: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', tone: 'accent' },
  reminder: { d: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9', tone: 'accent' },
  goal: { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', tone: 'accentStrong' },
  transaction: { d: 'M4 7h16v10H4zM4 11h16', tone: 'warm' },
  membership: { d: 'M4 7h16v10H4zM4 11h16', tone: 'warm' },
}

const PROJECT_KIND: Record<string, string> = { school: 'Escuela', school_project: 'Escuela', work: 'Trabajo', personal: 'Personal' }

// A dónde lleva cada resultado. Lo que no tiene ruta propia lleva a su sección.
export function hitHref(hit: SearchHit): string {
  switch (hit.kind) {
    case 'task':
      return '/tareas'
    case 'project':
      return hit.detail === 'school' ? '/escuela' : `/proyectos/${hit.id}`
    case 'event':
      return '/agenda'
    case 'reminder':
      return '/recordatorios'
    case 'goal':
      return '/dia-a-dia/metas'
    case 'transaction':
      return hit.date ? `/finanzas/movimientos?quincena=${periodOf(hit.date)}` : '/finanzas/movimientos'
    case 'membership':
      return '/finanzas/membresias'
  }
}

// La segunda línea ("Agenda · 14 de octubre", "Movimiento · −$1,180 · 5 de octubre").
export function hitSub(hit: SearchHit): string {
  const day = hit.date && hit.date.length === 10 ? formatDayMonth(hit.date) : null
  switch (hit.kind) {
    case 'task':
      return ['Tarea', day].filter(Boolean).join(' · ')
    case 'project':
      return `Proyecto · ${PROJECT_KIND[hit.detail ?? ''] ?? 'Proyecto'}`
    case 'event':
      return ['Agenda', day].filter(Boolean).join(' · ')
    case 'reminder':
      return 'Recordatorio'
    case 'goal':
      return ['Meta', day ? `para el ${day}` : null].filter(Boolean).join(' · ')
    case 'transaction': {
      const sign = hit.detail === 'income' || hit.detail === 'adjustment_in' ? '+' : '−'
      return ['Movimiento', hit.amountCents === null ? null : `${sign}${formatMoney(hit.amountCents)}`, day].filter(Boolean).join(' · ')
    }
    case 'membership':
      return ['Membresía', hit.amountCents === null ? null : formatMoney(hit.amountCents)].filter(Boolean).join(' · ')
  }
}
