# 2026-12-09 · Lista de mejoras: las rápidas

De la lista de mejoras de la usuaria (Finanzas, Tareas, Inicio y Proyectos).

- **"Otros"** va primero en la lista de categorías (se ordena al cargar, en `features/finance/api.ts`). No se quitó.
- **Limpiar quincena:** botón de solo ícono en rojo, junto a "Movimiento" en Resumen y Movimientos; en el teléfono queda bajo las pestañas.
- **Tareas:** filtro "Sin proyecto", y el chip del proyecto ya no se esconde al filtrar.
- **Inicio:** los cobros de membresías salen en "Esta semana" (`listWeekPayments`).
- **Proyectos:** el texto de los objetivos se edita en el formulario sin perder si estaban cumplidos (el PATCH acepta `{ id, text }`). La edición desde el Resumen se probó y se quitó a pedido.
- **Portadas:** nuevas Trabajo, Escuela, Ideas y Salud. 'olas' y 'estrella' ya no se ofrecen pero siguen válidas. Un proyecto nuevo arranca con 'tablero'.

Verificado: `tsc`, `eslint` y los e2e de Proyectos, Escuela y adjuntos (71). **Nada visto en pantalla por Claude** (el servidor local pide login). Sin migraciones. La API hay que reiniciarla (y desplegarla) para que acepte las portadas nuevas.

Lo de recordatorios (2026-12-03) quedó fuera de este commit.
