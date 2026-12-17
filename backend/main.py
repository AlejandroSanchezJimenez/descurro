import os
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .connectors import CONNECTORS, RawJob
from .cv_parser import extract_text_from_pdf, parse_cv_text
from .database import (
    get_cv_profile,
    get_settings,
    get_stats,
    init_db,
    list_jobs,
    save_cv_profile,
    set_setting,
    update_job_status,
    upsert_job,
)
from .matcher import score_job_against_cv

load_dotenv()
init_db()

app = FastAPI(title="CV-Matcher API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CvTextPayload(BaseModel):
    raw_text: str
    filename: str = "CV pegado"
    skills: list[str] | None = None
    keywords: list[str] | None = None
    seniority: str | None = None


class SyncPayload(BaseModel):
    sources: list[str] = ["remotive", "arbeitnow"]
    query: str = ""
    location: str = ""
    limit: int = 20


class ManualJobPayload(BaseModel):
    title: str
    company: str = ""
    location: str = "España / Remoto"
    salary: str = ""
    description: str
    url: str = ""
    source: str = "manual"


class SwipePayload(BaseModel):
    action: Literal["save", "discard", "apply", "undo"]


class SettingsPayload(BaseModel):
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    adzuna_country: str = "es"


def _rescore_pending_jobs(cv_profile: dict) -> int:
    pending = list_jobs(status="pending", min_score=0)
    for job in pending:
        score_data = score_job_against_cv(job, cv_profile)
        job.update(score_data)
        upsert_job(job)
    return len(pending)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "connectors": list(CONNECTORS.keys())}


@app.get("/api/cv")
def get_cv() -> dict:
    return {"cv": get_cv_profile()}


@app.post("/api/cv/upload")
async def upload_cv(file: UploadFile = File(...)) -> dict:
    content = await file.read()
    filename = file.filename or "cv.pdf"

    if filename.lower().endswith(".pdf"):
        text = extract_text_from_pdf(content)
    else:
        text = content.decode("utf-8", errors="ignore")

    if not text.strip():
        raise HTTPException(status_code=400, detail="No se pudo extraer texto del archivo.")

    parsed = parse_cv_text(text)
    saved = save_cv_profile(
        filename=filename,
        raw_text=parsed["raw_text"],
        skills=parsed["skills"],
        keywords=parsed["keywords"],
        seniority=parsed["seniority"],
        summary=parsed["summary"],
    )
    rescored = _rescore_pending_jobs(saved)
    return {"cv": saved, "rescored_jobs": rescored}


@app.post("/api/cv/text")
def save_cv_from_text(payload: CvTextPayload) -> dict:
    if not payload.raw_text.strip():
        raise HTTPException(status_code=400, detail="El texto del CV no puede estar vacío.")

    parsed = parse_cv_text(payload.raw_text)
    skills = payload.skills if payload.skills is not None else parsed["skills"]
    keywords = payload.keywords if payload.keywords is not None else parsed["keywords"]
    seniority = payload.seniority if payload.seniority is not None else parsed["seniority"]
    summary = f"Perfil {seniority.upper()} con {len(skills)} tecnologías: {', '.join(skills[:6])}." if skills else parsed["summary"]

    saved = save_cv_profile(
        filename=payload.filename,
        raw_text=payload.raw_text.strip(),
        skills=skills,
        keywords=keywords,
        seniority=seniority,
        summary=summary,
    )
    rescored = _rescore_pending_jobs(saved)
    return {"cv": saved, "rescored_jobs": rescored}


@app.get("/api/jobs")
def get_jobs(
    status: str = Query("pending"),
    min_score: int = Query(0, ge=0, le=100),
    source: str = Query("all"),
) -> dict:
    jobs = list_jobs(status=status, min_score=min_score, source=source)
    return {"jobs": jobs, "stats": get_stats()}


@app.post("/api/jobs/sync")
async def sync_jobs(payload: SyncPayload) -> dict:
    cv = get_cv_profile()
    settings = get_settings()

    query = payload.query.strip()
    if not query and cv and cv.get("keywords"):
        query = " ".join(cv["keywords"][:2])

    adzuna_id = settings.get("adzuna_app_id") or os.getenv("ADZUNA_APP_ID", "")
    adzuna_key = settings.get("adzuna_app_key") or os.getenv("ADZUNA_APP_KEY", "")
    adzuna_country = settings.get("adzuna_country") or os.getenv("ADZUNA_COUNTRY", "es")

    added = 0
    skipped = 0
    errors: dict[str, str] = {}

    for src in payload.sources:
        connector = CONNECTORS.get(src)
        if not connector:
            errors[src] = "Conector desconocido"
            continue
        try:
            raw_jobs: list[RawJob] = await connector.fetch_jobs(
                query=query,
                location=payload.location,
                limit=payload.limit,
                app_id=adzuna_id,
                app_key=adzuna_key,
                country=adzuna_country,
            )
            for raw in raw_jobs:
                if not raw.url:
                    continue
                job_dict = asdict(raw)
                score_data = score_job_against_cv(job_dict, cv)
                job_dict.update(score_data)
                is_new, _ = upsert_job(job_dict)
                if is_new:
                    added += 1
                else:
                    skipped += 1
        except Exception as exc:
            errors[src] = str(exc)

    return {
        "added": added,
        "skipped": skipped,
        "query_used": query,
        "errors": errors,
        "stats": get_stats(),
    }


@app.post("/api/jobs/manual")
def add_manual_job(payload: ManualJobPayload) -> dict:
    cv = get_cv_profile()
    ext_id = str(uuid.uuid4())[:12]
    url = payload.url.strip() or f"https://cv-matcher.local/offer/{ext_id}"
    job_dict = {
        "external_id": ext_id,
        "source": payload.source,
        "title": payload.title.strip(),
        "company": payload.company.strip() or "Empresa",
        "location": payload.location.strip(),
        "salary": payload.salary.strip(),
        "description": payload.description.strip(),
        "url": url,
        "published_at": "Hoy",
    }
    job_dict.update(score_job_against_cv(job_dict, cv))
    is_new, job_id = upsert_job(job_dict)
    return {"added": is_new, "job_id": job_id, "stats": get_stats()}


@app.post("/api/jobs/demo")
def load_demo_jobs() -> dict:
    cv = get_cv_profile()
    demo_offers = [
        {
            "external_id": "demo-1",
            "source": "adzuna",
            "title": "Frontend Developer (React + TypeScript)",
            "company": "Nébula Digital Madrid",
            "location": "Madrid / Híbrido",
            "salary": "32.000€ - 40.000€",
            "description": "Buscamos desarrollador Frontend con experiencia en React, TypeScript, Vite, Tailwind CSS, consumo de APIs REST y Git. Valoramos conocimientos de Three.js o animaciones web.",
            "url": "https://www.adzuna.es/search?q=react+typescript",
            "published_at": "Hace 1 día",
        },
        {
            "external_id": "demo-2",
            "source": "remotive",
            "title": "Python & FastAPI Backend Engineer",
            "company": "DataPulse Europe",
            "location": "Remoto (España / EU)",
            "salary": "38.000€ - 48.000€",
            "description": "Desarrollo de microservicios en Python con FastAPI, PostgreSQL/SQL, Docker y CI/CD en GitHub Actions. Trabajo 100% remoto con equipo internacional en inglés.",
            "url": "https://remotive.com/remote-jobs/software-dev",
            "published_at": "Hace 2 días",
        },
        {
            "external_id": "demo-3",
            "source": "arbeitnow",
            "title": "Junior Fullstack Developer (React + Node.js)",
            "company": "Vértice Labs",
            "location": "Barcelona / Remoto",
            "salary": "24.000€ - 29.000€",
            "description": "Puesto Junior para trabajar con JavaScript, TypeScript, React, Node.js, Express y MongoDB. Metodología Agile Scrum y mentoría directa.",
            "url": "https://www.arbeitnow.com/",
            "published_at": "Hoy",
        },
        {
            "external_id": "demo-4",
            "source": "adzuna",
            "title": "Senior Java Spring Boot Architect",
            "company": "Banco Ibérico Tech",
            "location": "Madrid",
            "salary": "60.000€ - 75.000€",
            "description": "Arquitectura bancaria en Java 21, Spring Boot, Kubernetes, Oracle SQL y microservicios distribuidos. Imprescindible +6 años de experiencia.",
            "url": "https://www.adzuna.es/search?q=java+senior",
            "published_at": "Hace 3 días",
        },
        {
            "external_id": "demo-5",
            "source": "remotive",
            "title": "Creative WebGL / Three.js Engineer",
            "company": "Studio Kinetic",
            "location": "Remoto",
            "salary": "42.000€ - 55.000€",
            "description": "Experiencias 3D interactivas con Three.js, WebGL, GLSL Shaders, GSAP, TypeScript y Vite. Ideal para perfiles apasionados por el diseño visual.",
            "url": "https://remotive.com/",
            "published_at": "Hoy",
        },
    ]

    added = 0
    for offer in demo_offers:
        offer_copy = dict(offer)
        offer_copy.update(score_job_against_cv(offer_copy, cv))
        is_new, _ = upsert_job(offer_copy)
        if is_new:
            added += 1
    return {"added": added, "stats": get_stats()}


@app.post("/api/jobs/{job_id}/swipe")
def swipe_job(job_id: int, payload: SwipePayload) -> dict:
    status_map = {
        "save": "saved",
        "discard": "discarded",
        "apply": "applied",
        "undo": "pending",
    }
    updated = update_job_status(job_id, status_map[payload.action])
    if not updated:
        raise HTTPException(status_code=404, detail="Oferta no encontrada.")
    return {"job": updated, "stats": get_stats()}


@app.get("/api/stats")
def stats() -> dict:
    return {"stats": get_stats()}


@app.get("/api/settings")
def read_settings() -> dict:
    s = get_settings()
    return {
        "adzuna_app_id": s.get("adzuna_app_id") or os.getenv("ADZUNA_APP_ID", ""),
        "adzuna_app_key_configured": bool(s.get("adzuna_app_key") or os.getenv("ADZUNA_APP_KEY", "")),
        "adzuna_country": s.get("adzuna_country") or os.getenv("ADZUNA_COUNTRY", "es"),
    }


@app.post("/api/settings")
def write_settings(payload: SettingsPayload) -> dict:
    if payload.adzuna_app_id.strip():
        set_setting("adzuna_app_id", payload.adzuna_app_id.strip())
    if payload.adzuna_app_key.strip():
        set_setting("adzuna_app_key", payload.adzuna_app_key.strip())
    if payload.adzuna_country.strip():
        set_setting("adzuna_country", payload.adzuna_country.strip())
    return {"ok": True}


# Serve built frontend if present
DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=DIST_DIR, html=True), name="frontend")
