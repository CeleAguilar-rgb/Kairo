# 2026-12-09 · Proyectos de escuela conectados con Escuela

**Hecho en:** Claude Code

## Qué se hizo
- Las materias (proyectos por dentro) ya no salen en Proyectos ni en Inicio (`projects.is_subject`).
- Un proyecto de Escuela puede ser de una materia (`projects.subject_project_id`, selector en Nuevo/Editar proyecto).
- En Escuela → Materias, cada materia lista sus proyectos con su avance.
- Migración `0020_subject_projects` (con relleno de las materias que ya existían) **aplicada**.

## Pendiente
- Verlo en pantalla. Desplegar la API.
- Sigue de las grandes: sección Escuela y doble carrera, lo visual, y al final canciones en Enfoque.
