# 2026-12-15 · "Limpiar quincena" no quitaba el "Traes"

**Hecho en:** Claude Code

## Qué se hizo
- Se corrigió `Dejar "Te queda" en $0`: el ajuste se anotaba dentro de la quincena, así que "Te queda" bajaba a $0 pero "Traes $X" (que solo suma lo anterior al primer día) seguía igual.
- Ahora son hasta dos ajustes: lo que se traía se cancela con fecha del día anterior a la quincena, y lo que sobre o falte de la quincena misma, con fecha de hoy.
- Prueba nueva en los e2e de Finanzas; pasan los 57 y el typecheck de la API.

## Archivos o partes importantes que se tocaron
- `apps/api/src/modules/finance/finance-clear.repository.ts`
- `apps/api/test/finance.e2e-spec.ts`

## Quedó pendiente
- Commit, desplegar la API y verlo en pantalla con una cuenta real.
