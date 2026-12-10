# 2026-12-09 · Recordatorios: alarma en pantalla con sonido

**Hecho en:** Claude Code

## Qué se hizo
- Cuando un recordatorio toca, sale en medio de la pantalla con un sonido que se repite. Solo se quita con "Entendido" o a los 20 minutos (`features/shortcuts/components/ReminderAlarm.tsx`).
- La app revisa los avisos cada 15 s, también con la pestaña atrás.

## Pendiente
- Probarlo con la cuenta real (`pnpm dev`, un recordatorio a 2 minutos).
- En línea necesita Supabase Cron (pasos en `2026-12-03-recordatorios-avisan-solos.md`).
- Con Kairo cerrado solo llega el aviso del navegador, sin esta alarma.
