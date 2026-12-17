import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(__file__).resolve().parent.parent / "cv_matcher.db"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cv_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                filename TEXT NOT NULL DEFAULT '',
                raw_text TEXT NOT NULL DEFAULT '',
                skills_json TEXT NOT NULL DEFAULT '[]',
                keywords_json TEXT NOT NULL DEFAULT '[]',
                seniority TEXT NOT NULL DEFAULT 'mid',
                summary TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                external_id TEXT NOT NULL,
                source TEXT NOT NULL,
                title TEXT NOT NULL,
                company TEXT NOT NULL DEFAULT '',
                location TEXT NOT NULL DEFAULT '',
                salary TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                url TEXT NOT NULL UNIQUE,
                published_at TEXT NOT NULL DEFAULT '',
                match_score INTEGER NOT NULL DEFAULT 0,
                matched_skills_json TEXT NOT NULL DEFAULT '[]',
                missing_skills_json TEXT NOT NULL DEFAULT '[]',
                match_summary TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending',
                swiped_at TEXT,
                created_at TEXT NOT NULL,
                UNIQUE(source, external_id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )


def get_cv_profile() -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM cv_profile WHERE id = 1").fetchone()
        if not row:
            return None
        return {
            "filename": row["filename"],
            "raw_text": row["raw_text"],
            "skills": json.loads(row["skills_json"]),
            "keywords": json.loads(row["keywords_json"]),
            "seniority": row["seniority"],
            "summary": row["summary"],
            "updated_at": row["updated_at"],
        }


def save_cv_profile(
    filename: str,
    raw_text: str,
    skills: list[str],
    keywords: list[str],
    seniority: str,
    summary: str,
) -> dict[str, Any]:
    now = utc_now()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO cv_profile (id, filename, raw_text, skills_json, keywords_json, seniority, summary, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                filename = excluded.filename,
                raw_text = excluded.raw_text,
                skills_json = excluded.skills_json,
                keywords_json = excluded.keywords_json,
                seniority = excluded.seniority,
                summary = excluded.summary,
                updated_at = excluded.updated_at
            """,
            (
                filename,
                raw_text,
                json.dumps(skills, ensure_ascii=False),
                json.dumps(keywords, ensure_ascii=False),
                seniority,
                summary,
                now,
            ),
        )
    return get_cv_profile() or {}


def _row_to_job(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "external_id": row["external_id"],
        "source": row["source"],
        "title": row["title"],
        "company": row["company"],
        "location": row["location"],
        "salary": row["salary"],
        "description": row["description"],
        "url": row["url"],
        "published_at": row["published_at"],
        "match_score": row["match_score"],
        "matched_skills": json.loads(row["matched_skills_json"]),
        "missing_skills": json.loads(row["missing_skills_json"]),
        "match_summary": row["match_summary"],
        "status": row["status"],
        "swiped_at": row["swiped_at"],
        "created_at": row["created_at"],
    }


def upsert_job(job: dict[str, Any]) -> tuple[bool, int]:
    """Insert a new job if not already seen; update score if still pending."""
    now = utc_now()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id, status FROM jobs WHERE url = ? OR (source = ? AND external_id = ?)",
            (job["url"], job["source"], job["external_id"]),
        ).fetchone()

        if existing:
            if existing["status"] == "pending":
                conn.execute(
                    """
                    UPDATE jobs SET
                        match_score = ?,
                        matched_skills_json = ?,
                        missing_skills_json = ?,
                        match_summary = ?
                    WHERE id = ?
                    """,
                    (
                        job["match_score"],
                        json.dumps(job["matched_skills"], ensure_ascii=False),
                        json.dumps(job["missing_skills"], ensure_ascii=False),
                        job["match_summary"],
                        existing["id"],
                    ),
                )
            return False, int(existing["id"])

        cur = conn.execute(
            """
            INSERT INTO jobs (
                external_id, source, title, company, location, salary,
                description, url, published_at, match_score,
                matched_skills_json, missing_skills_json, match_summary,
                status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                job["external_id"],
                job["source"],
                job["title"],
                job.get("company", ""),
                job.get("location", ""),
                job.get("salary", ""),
                job.get("description", ""),
                job["url"],
                job.get("published_at", ""),
                job["match_score"],
                json.dumps(job.get("matched_skills", []), ensure_ascii=False),
                json.dumps(job.get("missing_skills", []), ensure_ascii=False),
                job.get("match_summary", ""),
                now,
            ),
        )
        return True, int(cur.lastrowid)


def list_jobs(status: str = "pending", min_score: int = 0, source: str | None = None) -> list[dict[str, Any]]:
    query = "SELECT * FROM jobs WHERE status = ? AND match_score >= ?"
    params: list[Any] = [status, min_score]
    if source and source != "all":
        query += " AND source = ?"
        params.append(source)

    if status == "pending":
        query += " ORDER BY match_score DESC, id DESC"
    else:
        query += " ORDER BY swiped_at DESC, id DESC"

    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
        return [_row_to_job(r) for r in rows]


def update_job_status(job_id: int, status: str) -> dict[str, Any] | None:
    now = utc_now() if status != "pending" else None
    with get_conn() as conn:
        conn.execute(
            "UPDATE jobs SET status = ?, swiped_at = ? WHERE id = ?",
            (status, now, job_id),
        )
        row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        return _row_to_job(row) if row else None


def get_stats() -> dict[str, int]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT status, COUNT(*) as count FROM jobs GROUP BY status"
        ).fetchall()
        counts = {"pending": 0, "saved": 0, "discarded": 0, "applied": 0}
        for r in rows:
            counts[r["status"]] = r["count"]
        return counts


def set_setting(key: str, value: str) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (key, value),
        )


def get_settings() -> dict[str, str]:
    with get_conn() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
        return {r["key"]: r["value"] for r in rows}
