import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from '../app.module.js'
import { DB } from '../common/db/db.module.js'
import { JobsService } from './jobs.service.js'

const MINUTE_MS = 60_000

// Solo para desarrollo: hace en tu computadora lo que en producción hace Supabase Cron (cron.sql), correr la tarea
// "minute" al empezar cada minuto, para que los recordatorios avisen solos mientras corre `pnpm dev`. Es un proceso
// aparte y no un timer dentro de la API: en Vercel la API no se queda prendida (architecture.md, "Despliegue").
// La tarea diaria no se repite aquí; si hace falta, `pnpm jobs:run daily`.
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] })
  const jobs = app.get(JobsService)
  let timer: NodeJS.Timeout | undefined

  // La siguiente vuelta se agenda al terminar esta (al empezar el minuto que sigue): nunca hay dos a la vez. Los
  // errores no la tumban: JobsService ya los atrapa y los anota.
  async function tick() {
    const result = await jobs.minute()
    if (typeof result.reminders === 'number' && result.reminders > 0) console.log(`[jobs] Avisos de recordatorios creados: ${result.reminders}`)
    timer = setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS))
  }

  async function stop() {
    clearTimeout(timer)
    // El pool de conexiones mantiene vivo el proceso (mismo motivo que run-jobs.ts).
    await app.get<{ $client: { end: () => Promise<void> } }>(DB).$client.end()
    await app.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void stop())
  process.on('SIGTERM', () => void stop())

  console.log('[jobs] Revisando recordatorios cada minuto (Ctrl+C para parar).')
  await tick()
}

main()
