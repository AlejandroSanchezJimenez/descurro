# Descurro

Aplicación tipo **Tinder para ofertas de empleo** que funciona **100% en el navegador** (ideal para **GitHub Pages**): cada persona sube su CV (PDF o texto), sus datos y swipes se guardan localmente en su propio navegador (`localStorage`), y la app calcula la afinidad al instante.

## Despliegue en GitHub Pages
El repositorio incluye el workflow [deploy.yml](.github/workflows/deploy.yml):
1. Sube el proyecto a GitHub en la rama `main`.
2. En tu repositorio, ve a **Settings → Pages → Source** y selecciona **GitHub Actions**.
3. Cada push a `main` compilará `frontend/` y publicará la app automáticamente.

## Desarrollo local
```powershell
cd frontend
npm install
npm run dev
```
Abre `http://localhost:5173`.

> También se incluye una carpeta opcional `backend/` en Python/FastAPI por si en el futuro quieres añadir un proxy o conectores que requieran servidor (por ejemplo, scraping o APIs sin CORS).
