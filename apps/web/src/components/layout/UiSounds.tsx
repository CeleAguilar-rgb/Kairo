'use client'

import { useEffect } from 'react'

import { playSound } from '@/lib/sound'

// Lo que suena al tocarse. Las casillas no: marcar una tarea ya tiene su propio sonido.
const CLICKABLE = 'button, a[href], summary, select, [role="tab"], [role="radio"], [role="menuitem"], [role="option"]'

// Los sonidos de la interfaz, en un solo lugar para toda la app: así ningún botón tiene que acordarse de sonar.
// Se apagan con el mismo interruptor que los demás. `data-sound="none"` calla un elemento suelto.
export function UiSounds() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target.closest(`[role="switch"], [role="checkbox"], ${CLICKABLE}`) : null
      if (!target || target.matches(':disabled, [aria-disabled="true"], [role="checkbox"], [data-sound="none"]')) return
      if (target.getAttribute('role') === 'switch') playSound(target.getAttribute('aria-checked') === 'true' ? 'switchOff' : 'switchOn')
      else playSound('tap')
    }
    // En captura: antes de que el clic cambie o quite el elemento.
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  return null
}
