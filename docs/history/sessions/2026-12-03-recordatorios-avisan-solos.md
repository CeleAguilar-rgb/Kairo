# 2026-12-03 · Recordatorios: que avisen solos

**Hecho en:** Claude Code

## Qué se hizo
- La usuaria reportó que los recordatorios "no salen", tanto en su computadora como en la versión de Vercel. La causa: **nadie disparaba la revisión de cada minuto** (`RemindersJobs.notifyDue`, que sí estaba bien hecha). En local solo existía `pnpm jobs:run minute` a mano; en producción la dispara Supabase Cron, pero `apps/api/src/jobs/cron.sql` nunca se aplicó. Además, la campana solo pedía los avisos al entrar, al abrirla o al volver a la pestaña, así que con Kairo abierto un aviso nuevo no se veía.
- **En local:** `pnpm dev` corre además `dev:jobs` (`apps/api/src/jobs/watch-jobs.ts`), un proceso aparte que llama a la tarea `minute` al empezar cada minuto e imprime `[jobs] Avisos de recordatorios creados: N` cuando crea alguno.
- **En el front (sirve para local y en línea):** con la pestaña a la vista, `ShortcutsContext` pide los avisos cada 60 s; un aviso sin leer que no estaba en la carga anterior sale como toast con su título. Los que ya había al entrar no saltan (se ven en la campana).
- **Tests:** dos e2e nuevos en `apps/api/test/reminders.e2e-spec.ts` ("avisar a su hora"): un recordatorio vencido crea su aviso una sola vez, solo para su dueña, uno listo no avisa, y con la hora pospuesta vuelve a avisar. Corren con fechas del 1 de enero de 2001 para no tocar la cuenta real (la revisión recorre a todas las personas, pero solo mira las 24 horas anteriores a `now`).
- `tsc` (api y web), `eslint` (web completo; en la api, todo lo tocado) y los e2e de Recordatorios (11), Tareas programadas y Avisos (13) pasan. `watch-jobs.ts` se probó arrancando contra la base real.

## Decisiones tomadas
- #66: `dev:jobs` en desarrollo y la campana revisando cada minuto con toast (también en docs/guides/decisions.md).

## Archivos o partes importantes que se tocaron
- `apps/api/src/jobs/watch-jobs.ts` (nuevo), `apps/api/package.json` (`dev:jobs`), `package.json` (`turbo run dev dev:jobs`), `turbo.json` (tarea `dev:jobs`).
- `apps/web/src/features/shortcuts/ShortcutsContext.tsx`.
- `apps/api/test/reminders.e2e-spec.ts`.
- `docs/guides/architecture.md` (Tareas programadas), `docs/guides/decisions.md`.

## Quedó pendiente
- **Encender Supabase Cron para la versión en línea** (lleva secretos, lo hace la usuaria):
  1. En Vercel, proyecto `kairo-api` → Settings → Environment Variables: que exista `JOB_SECRET` (un valor largo y aleatorio). Si se agrega, volver a desplegar la API.
  2. En Supabase → Database → Extensions: activar `pg_cron` y `pg_net`.
  3. En el SQL Editor, una sola vez: `select vault.create_secret('<el mismo JOB_SECRET>', 'kairo_job_secret');`
  4. Copiar `apps/api/src/jobs/cron.sql`, cambiar `<API_URL>` por `https://kairo-api-five.vercel.app` (dos veces) y correrlo en el SQL Editor.
  5. Comprobar: `select * from cron.job;` muestra `kairo-jobs-minute` y `kairo-jobs-daily`; a los pocos minutos, `select status_code, content from net._http_response order by created desc limit 5;` debe dar `200` (un `404` significa que el secreto no coincide).
- No se vio en el navegador con la cuenta real: crear un recordatorio para dentro de 2 minutos con `pnpm dev` corriendo y esperar el toast y el punto de la campana.
- Con la pestaña cerrada o en otra app, el aviso solo llega si se activaron los avisos del navegador (campana → "Activar").
- `pnpm lint` de la api falla por un error que ya estaba en `main`: `test/attachments.e2e-spec.ts:330`, `_omitted` sin usar.

## Notas para la siguiente sesión
- Si un recordatorio no avisa en local, revisar en la terminal de `pnpm dev` la línea `[jobs] Revisando recordatorios cada minuto`.
