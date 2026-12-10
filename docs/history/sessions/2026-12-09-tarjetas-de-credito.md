# 2026-12-09 · Tarjetas de crédito con su deuda

**Hecho en:** Claude Code

## Qué se hizo
- Una tarjeta de crédito puede llevar su deuda: "lo que debes hoy" y pago mensual (`PUT /v1/finance/cards/:id/credit`; dentro de cada tarjeta de crédito, en Finanzas → Membresías).
- Desde entonces, las compras con ella cuentan en Gastos y presupuesto pero no bajan "Te queda" (`transactions.on_credit`); el pago de la deuda sí. Las compras anteriores no cambian.
- El pago mensual sale en "Próximos pagos" de Inicio según el día límite.
- Migración `0019_credit_cards` **ya aplicada**.

## Pendiente
- Verlo en pantalla. Desplegar la API.
- Sigue de las grandes: proyectos de escuela conectados con Escuela, sección Escuela y doble carrera, lo visual, y al final canciones en Enfoque.
