import math
import re
from collections import Counter
from typing import Any

from .cv_parser import STOPWORDS, detect_seniority, extract_skills


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-zA-ZáéíóúñÁÉÍÓÚÑ0-9\+\.#]{2,}", text.lower())
    return [t for t in tokens if t not in STOPWORDS]


def _cosine_similarity(text_a: str, text_b: str) -> float:
    tokens_a = _tokenize(text_a)
    tokens_b = _tokenize(text_b)
    if not tokens_a or not tokens_b:
        return 0.0

    tf_a = Counter(tokens_a)
    tf_b = Counter(tokens_b)
    vocab = set(tf_a.keys()) | set(tf_b.keys())

    dot = sum(tf_a[w] * tf_b[w] for w in vocab)
    norm_a = math.sqrt(sum(v * v for v in tf_a.values()))
    norm_b = math.sqrt(sum(v * v for v in tf_b.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def score_job_against_cv(job: dict[str, Any], cv_profile: dict[str, Any] | None) -> dict[str, Any]:
    """Compute 0-100 match score, matched skills, missing skills, and explanation."""
    if not cv_profile or not cv_profile.get("raw_text"):
        return {
            "match_score": 50,
            "matched_skills": [],
            "missing_skills": extract_skills(f"{job.get('title', '')} {job.get('description', '')}")[:5],
            "match_summary": "Sube tu CV para calcular una afinidad real con esta oferta.",
        }

    job_text = f"{job.get('title', '')} {job.get('title', '')} {job.get('description', '')}"
    cv_skills = set(cv_profile.get("skills", []))
    job_skills = extract_skills(job_text)

    matched_skills = [s for s in job_skills if s in cv_skills]
    missing_skills = [s for s in job_skills if s not in cv_skills]

    # 1. Skill overlap score (0..65)
    if job_skills:
        skill_ratio = len(matched_skills) / len(job_skills)
        skill_score = skill_ratio * 65.0
    else:
        # Fallback if job description didn't mention standard skills
        skill_score = 25.0

    # 2. Textual / semantic cosine similarity (0..25)
    sim = _cosine_similarity(cv_profile["raw_text"], job_text)
    sim_score = min(sim * 60.0, 25.0)

    # 3. Seniority alignment (0..10, or penalty if mismatch)
    cv_sen = cv_profile.get("seniority", "mid")
    job_sen = detect_seniority(job_text)
    seniority_score = 10.0
    seniority_note = ""
    if cv_sen == "junior" and job_sen == "senior":
        seniority_score = -10.0
        seniority_note = "Pide perfil Senior y tu CV figura como Junior."
    elif cv_sen == "senior" and job_sen == "junior":
        seniority_score = 2.0
        seniority_note = "Oferta Junior (por debajo de tu seniority)."
    elif cv_sen == job_sen:
        seniority_score = 10.0

    raw_score = int(round(max(5.0, min(99.0, skill_score + sim_score + seniority_score))))

    reasons: list[str] = []
    if matched_skills:
        reasons.append(f"Encajas en {', '.join(matched_skills[:4])}")
    if missing_skills:
        reasons.append(f"Te piden {', '.join(missing_skills[:3])}")
    if seniority_note:
        reasons.append(seniority_note)
    if not reasons:
        reasons.append("Afinidad general por palabras clave del puesto.")

    return {
        "match_score": raw_score,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "match_summary": " · ".join(reasons),
    }
