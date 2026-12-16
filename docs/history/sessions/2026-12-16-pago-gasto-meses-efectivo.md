# 2026-12-16 · Finanzas: "Ya la pagué", meses sin intereses y Efectivo

**Hecho en:** Claude Code

## Qué se hizo
- Un gasto con tarjeta de crédito dice si sube su deuda (o que la tarjeta todavía no la lleva).
- **"Ya la pagué"** (`transactions.paid_with_card_id`): la compra con crédito se pagó al momento con débito o efectivo. No es a crédito: no sube la deuda y baja "Te queda".
- **Meses sin intereses** (`transactions.installments`: 3, 6, 9, 12, 18, 24): la deuda sube completa; el pago del mes de la tarjeta (`paymentCents`) suma la parte de cada compra que siga corriendo. En Gastos cuenta completa el día de la compra.
- **Pestaña Efectivo**: cuánto se trae, "Saqué efectivo", "Deposité" y "Corregir". Pasar dinero es un movimiento `transfer` (`to_card_id`) que no cuenta en ingresos, gastos ni "Te queda". "Corregir" no anota movimiento: guarda la diferencia en `cards.balance_adjust_cents` (`PUT /v1/finance/cash`).

## Archivos o partes importantes que se tocaron
- Migración `0021_pay_now_installments_cash.sql` (ya aplicada).
- `apps/api/src/modules/finance/` (`cash.service.ts` es nuevo), `packages/shared/src/finance/`.
- `apps/web/src/features/finance/` (`CashView.tsx` es nuevo, `MovementDrawer.tsx`).

## Quedó pendiente
- Commit, push y desplegar API y front.
- Verlo con una cuenta real (se vio en el demo; la API tiene e2e, 63 pasan).
- "2 de 6" se calcula por meses de calendario desde la compra; puede ir uno adelante o atrás de la fecha límite real.
