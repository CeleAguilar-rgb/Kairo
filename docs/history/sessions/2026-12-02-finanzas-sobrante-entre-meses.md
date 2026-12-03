# 2026-12-02 · Finanzas: lo que sobra de un mes pasa al siguiente

**Hecho en:** Claude Code (sesión lateral, en `main`, sin commit)

## Qué se hizo
- La usuaria registró su nómina el 30 de noviembre y en diciembre "Te queda" arrancaba en $0. Causa: `totalsOf` solo sumaba los movimientos del mes visto, y la API solo manda los movimientos de la ventana de 6 meses.
- API: `TransactionsRepository.netBefore(userId, from)` suma todos los movimientos vivos anteriores a `from` (ingresos y retiros de ahorro suman; gastos, aportes y pagos de deuda restan). `GET /finance/records` devuelve ese número como `openingBalanceCents`.
- Front: `carriedInto` y `totalsWithCarry` (`features/finance/finance-utils.ts`) suman lo de antes de la ventana más lo que quedó de cada mes anterior al visto. `MonthTotals` tiene `carriedCents`, y `leftCents` ya lo incluye. Bajo "Te queda" dice "Traes $X de noviembre"; si no se trae nada, sigue diciendo los días que van. La demo manda `openingBalanceCents: 0`.
- Sin cambios en la base (no hubo migración).
- Ingresos, Gastos, Apartado, el Presupuesto y la gráfica de 6 meses (lo que quedó *ese* mes) no cambian.

## Decisiones tomadas
- #65: el sobrante se calcula, no se guarda; los meses negativos también se arrastran (también en docs/guides/decisions.md).

## Archivos o partes importantes que se tocaron
- `apps/api/src/modules/finance/transactions.repository.ts`, `records.service.ts`
- `apps/api/test/finance.e2e-spec.ts`: prueba nueva (cuenta lo de antes de `from`, no cuenta lo borrado ni lo de otra persona, "Deshacer" lo regresa) y el contrato con el campo nuevo.
- `apps/web/src/features/finance/finance-utils.ts`, `api.ts`, `types.ts`, `mock.ts`
- Docs: `decisions.md` (#65), `features.md`, `data-model.md`.

## Verificación
- `tsc` de web y api y `eslint` de lo tocado pasan.
- e2e de Finanzas: 48 pasan. Jobs, Papelera y Búsqueda: 19 pasan.
- **No se vio en el navegador**: el demo no arrancó porque ya había otro `next dev` corriendo en el puerto 3000 con la cuenta real, que pide iniciar sesión.

## Quedó pendiente
- Abrir Finanzas › Resumen en diciembre con tu cuenta: "Te queda" debe incluir lo que sobró de noviembre y decir "Traes $X de noviembre". Al mandar la nómina a la papelera debe bajar, y con "Deshacer" debe volver.
- La API en Vercel hay que desplegarla para que mande `openingBalanceCents`. Mientras no esté, el front usa 0 (`?? 0` en `api.ts`) y solo arrastra lo de dentro de la ventana de 6 meses.

## Notas para la siguiente sesión
- Conviene desplegar la API junto con el front.
