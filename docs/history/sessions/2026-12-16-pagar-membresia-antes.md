# 2026-12-16 · Pagar una membresía antes de su día

## Qué pasaba

El cobro de una membresía se crea hasta el día que toca, así que si se pagaba antes no había nada que marcar; y si se anotaba como gasto normal, el día del cobro salía pendiente igual (y marcarlo lo contaba doble).

## Qué se hizo

- `POST /v1/finance/memberships/:id/pay` con `{ dueOn }`: crea el cobro de ese día ya pagado, con el gasto fechado hoy. Solo acepta el próximo cobro; repetirlo no duplica.
- Las membresías traen `settledOn` (cobros pagados o cancelados de ayer en adelante). El próximo cobro se salta esos días, también en Inicio y en la Agenda.
- El aviso de "Mañana se cobra…" no sale si ese cobro ya se pagó.
- Botón **Ya la pagué** en la tabla de Membresías, con "Deshacer" en el aviso. También se deshace poniendo el cobro en Pendiente.
- Sin migración.

## Comprobado

- e2e de Finanzas: 64/64. `tsc` de API y web, eslint de Finanzas.
- Botón revisado en la demo, en escritorio y a 375px. No se probó con la cuenta real.

## Pendiente

- Commit, push y despliegue de API y web.

## Después: limpiar la quincena ya no regresa las pagadas a pendiente

- Limpiar manda el gasto a la papelera, y un cobro pagado sin gasto vuelve a Pendiente. Ahora la limpieza guarda en el cobro `kept_paid_at` (la misma hora que el `deleted_at` del gasto) y mientras coincidan sigue Pagada. Solo las que ya estaban en Pagada.
- Borrar ese gasto suelto sí lo regresa a Pendiente. Los cobros que se regresaron antes de este cambio no se tocan.
- Migración `0022_membership_kept_paid` (aplicada). e2e de Finanzas: 65/65.
- Sin commit ni despliegue.
