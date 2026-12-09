// Las quincenas de Finanzas (decisión #68), SIN zod a propósito (igual que constants.ts): la API y el front
// comparten estas cuentas para no repartir los días de dos maneras distintas.
//
// Una quincena se escribe `AAAA-MM-1` (del 1 al 15) o `AAAA-MM-2` (del 16 al último día del mes). Es la llave
// que viaja en la dirección (`?quincena=2026-12-2`) y en las peticiones.

export const FINANCE_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-[12]$/

// La quincena a la que pertenece un día (`AAAA-MM-DD`).
export function periodOf(date: string): string {
  return `${date.slice(0, 7)}-${Number(date.slice(8, 10)) <= 15 ? 1 : 2}`
}

// Los días que abarca, los dos incluidos. `to` es el 15 o el último día del mes (28, 29, 30 o 31).
export function periodRange(period: string): { from: string; to: string } {
  const month = period.slice(0, 7)
  if (period.endsWith('-1')) return { from: `${month}-01`, to: `${month}-15` }
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return { from: `${month}-16`, to: `${month}-${String(lastDay).padStart(2, '0')}` }
}
