# 2026-12-09 · Limpiar finanzas y quitar Escritos

**Pedido:** "un botón para limpiar toda la parte de finanzas" y "eliminar todo el apartado de Escritos". Plan aprobado antes de tocar nada; elegiste: borrar Escritos con su base de datos, limpiar a la papelera, botón en el encabezado de Finanzas. Decisión #67.

## Qué se hizo
- **Limpiar finanzas:** `POST /v1/finance/clear` con `{ confirm: true }` (`finance-clear.controller.ts` y `.repository.ts`), una transacción que pone la misma `deleted_at` a movimientos, ahorros, deudas, membresías y tarjetas del usuario. Categorías y avisos de presupuesto no se tocan. Front: `ClearFinanceButton` en `FinanceHeader` y `clearFinanceAction`. e2e nuevos en `finance.e2e-spec.ts` (50 pasan).
- **Escritos fuera:** `features/writings`, rutas `/escritos`, módulo de Nest, `shared/writings`, su e2e y su esquema. Quitado de Ctrl+K, Papelera (tipos y grupo "Escritos"), captura rápida (ya no hay "Nota"), catálogo y registro de módulos, textos del login. Docs actualizados.
- **Migración `0016_drop_writings.sql`** (generada con drizzle-kit, más un `DELETE` de `user_sections` con `writings`). **Ya aplicada (las tablas estaban vacías).** El valor `writings` se queda en el enum `module_id`.

## Falta
- Los archivos de Escritos que haya en Storage (portadas, fotos, mapas) no se borran solos.
- Ver el botón en el navegador con tu cuenta.
- `tsc` (api y web) y `eslint` pasan salvo un error previo en `attachments.e2e-spec.ts`. e2e de Finanzas, Papelera, Búsqueda y Cuenta pasan.

## Después: quincenas (decisión #68)
- Finanzas se reparte por quincena (`packages/shared/src/finance/period.ts`, `finance-utils.ts` del front, `?quincena=`). Gráfica con una barra por quincena (en el teléfono se desliza de lado), lo que sobra pasa de quincena a quincena.
- Presupuesto: el límite es por quincena (misma columna, sin migración); "Usar lo real" y los avisos usan la quincena en curso.
- "Limpiar finanzas" quedó como **Limpiar quincena**: solo movimientos de la quincena vista (`clearPeriod`), con e2e de bordes (15/16 y fin de febrero). Ya no toca ahorros, deudas, membresías, tarjetas ni categorías.
- Falta: verlo con una cuenta real y ajustar los límites del Presupuesto a lo que quieres por quincena.
