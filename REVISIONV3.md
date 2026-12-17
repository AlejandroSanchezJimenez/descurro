# Plan de Revisión v3 — Precisión del Match (Descurro)

Estudio enfocado en que solo suban ofertas **realmente afines** al CV, completado:

- [x] **1. Eliminar falsos positivos en extracción de skills**: Evitar que palabras comunes en inglés como `"react to"` o `"express yourself"` se detecten como `React` o `Express`.
- [x] **2. Detección de familia de rol (`Frontend`, `Backend`, `Fullstack`, `Mobile`, `Data`, `DevOps`, `QA`)**: Comparar el rol principal del CV frente al título de la oferta (bonificar roles compatibles y penalizar roles ajenos).
- [x] **3. Ponderación de Stack Principal vs Skills Periféricos**: Dar el doble de peso al stack técnico central (React, TypeScript, Node.js, etc.) frente a skills genéricos (Git, Scrum, HTML/CSS), y penalizar fuerte si el título de la oferta exige un lenguaje/framework principal que no dominas (ej. Java, C#/.NET, Go, SAP).
- [x] **4. Tests de precisión en Vitest**: Verificar que ofertas de soporte/ventas con `"react fast"`, ofertas de `Java/.NET` o `DevOps` queden por debajo de ofertas reales `Fullstack/Frontend React`.
