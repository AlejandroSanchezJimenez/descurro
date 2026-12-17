# Plan de Revisión y Mejoras — Descurro

Lista de mejoras detectadas tras la revisión técnica y de producto, completadas:

- [x] **1. Rendimiento (Lazy-load de PDF.js)**: Cargar `pdfjs-dist` de forma dinámica solo cuando el usuario sube un PDF para reducir el bundle inicial.
- [x] **2. Motor de matching mejorado**: Detectar años de experiencia requeridos en la oferta, añadir sinónimos de tecnologías y mejorar la explicación del encaje.
- [x] **3. Nuevo conector gratuito (Jobicy)**: Añadir conector público sin API key para ampliar la oferta de empleos remotos.
- [x] **4. Filtros de idioma/modalidad y limpieza rápida**: Filtrar ofertas por idioma (ES/EN) y modalidad (Remoto/Híbrido-Presencial), y añadir botón para descartar en bloque ofertas con baja afinidad (`< 40%`).
- [x] **5. Mini-CRM de candidaturas y papelera**: Soportar fases (`Guardada`, `Aplicada`, `Entrevista`, `Oferta`), notas rápidas por oferta y vista para recuperar ofertas descartadas.
- [x] **6. Backup portátil (Exportar / Importar JSON)**: Permitir guardar y restaurar CV, historial de ofertas y valoraciones de empresas entre navegadores.
