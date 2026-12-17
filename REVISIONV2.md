# Plan de Revisión v2 — Descurro

Lista de mejoras de calidad técnica detectadas en la segunda auditoría, completadas:

- [x] **1. Responsive móvil (`@media (max-width: 760px)`)**: Adaptar cabecera, pestañas y barra de filtros para evitar desbordamiento horizontal en pantallas pequeñas.
- [x] **2. Suite de tests unitarios (`Vitest`)**: Cubrir `detectSeniority` (regresión `"empleados"`), `formatExperienceBadge`, `detectLanguage`, `detectModality` y `scoreJobAgainstCv` (`Mid` vs `Senior`).
- [x] **3. Limpieza de CSS y foco accesible en modal**: Eliminar la clase `.brand-icon` sin uso y añadir foco automático al abrir `CompanyCompareModal`.
