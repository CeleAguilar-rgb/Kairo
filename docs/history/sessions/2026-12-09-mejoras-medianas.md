# 2026-12-09 · Lista de mejoras: las medianas

**Hecho en:** Claude Code

## Qué se hizo
- Finanzas: editar ahorros y deudas (`PATCH /v1/finance/savings/:id` y `debts/:id`; el total de una deuda no puede bajar de lo ya pagado).
- Finanzas: "Limpiar quincena" deja elegir ingresos, gastos y/o ahorros y pagos de deuda (`parts` en `POST /v1/finance/clear`).
- Finanzas: "Corregir" en la tarjeta "Te queda": se escribe cuánto hay de verdad y la diferencia se anota como movimiento "Ajuste". Cuenta como ingreso o gasto de la quincena.
- Proyectos: filtro por estado; los archivados ya no salen en "Todos". Agregar enlace va en un recuadro, con el nombre opcional.
- Tareas: los grupos de la Lista se pliegan y enseñan 5 filas ("Ver N más"). Con 10 o más hechas sale un aviso con "Borrar hechas" (`DELETE /v1/tasks/done`, a la papelera) y "Ahora no" (se calla 7 días en ese navegador).
- Inicio: "Próximos pagos" muestra "Te queda esta quincena" con hasta 3 presupuestos (los más gastados).

- Membresías: cada cobro nace **pendiente** y se marca pagada, no pagada o cancelada en la lista "Cobros"; solo pagada anota el gasto (tabla `membership_charges`, `PATCH /v1/finance/membership-charges/:id`). Los cobros ya anotados quedaron como pagados.
- Proyectos: estado nuevo **Por empezar**.
- Inicio: "Próximos pagos" solo lista los cobros de la quincena en curso.
- Migración `0017_membership_charges` **ya aplicada** a la base real.

- Corrección: "Corregir" anotaba un gasto. Ahora guarda un **ajuste** (`adjustment_in`/`adjustment_out`) que solo mueve "Te queda", y "Limpiar quincena" tiene la casilla "Dejar Te queda en $0". Migración `0018_adjustment_kind` **ya aplicada**. Pasan los e2e de Finanzas, Papelera y Buscar (68).

- Los cobros que ya tocaban y falten se crean al abrir Membresías o Inicio (hasta 60 días atrás, solo desde la última vez que se guardó la membresía), sin depender de la tarea diaria.

## Pendiente
- Ver todo en pantalla. `tsc`, `eslint` y los e2e de Finanzas (53) y Tareas (14) pasan. Hay que reiniciar y desplegar la API.
