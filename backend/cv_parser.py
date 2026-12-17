import io
import re
from collections import Counter
from pypdf import PdfReader

# Curated taxonomy of tech & professional skills (canonical name -> regex patterns)
SKILL_PATTERNS: dict[str, list[str]] = {
    "Python": [r"\bpython\b"],
    "JavaScript": [r"\bjavascript\b", r"\bjs\b"],
    "TypeScript": [r"\btypescript\b", r"\bts\b"],
    "React": [r"\breact(?:\.js|js)?\b"],
    "Next.js": [r"\bnext(?:\.js|js)\b"],
    "Vue": [r"\bvue(?:\.js|js)?\b"],
    "Angular": [r"\bangular\b"],
    "HTML/CSS": [r"\bhtml5?\b", r"\bcss3?\b"],
    "Tailwind CSS": [r"\btailwind(?:css)?\b"],
    "Node.js": [r"\bnode(?:\.js|js)\b"],
    "FastAPI": [r"\bfastapi\b"],
    "Django": [r"\bdjango\b"],
    "Flask": [r"\bflask\b"],
    "Express": [r"\bexpress(?:\.js|js)?\b"],
    "Java": [r"\bjava\b(?!script)"],
    "Spring Boot": [r"\bspring\s*boot\b", r"\bspring\b"],
    "C# / .NET": [r"\bc#\b", r"\b\.net\b", r"\bdotnet\b"],
    "Go": [r"\bgolang\b"],
    "Rust": [r"\brust\b"],
    "PHP": [r"\bphp\b", r"\blaravel\b", r"\bsymfony\b"],
    "SQL": [r"\bsql\b", r"\bpostgresql\b", r"\bpostgres\b", r"\bmysql\b", r"\bsqlite\b"],
    "MongoDB": [r"\bmongodb\b", r"\bmongo\b"],
    "Redis": [r"\bredis\b"],
    "Docker": [r"\bdocker\b"],
    "Kubernetes": [r"\bkubernetes\b", r"\bk8s\b"],
    "AWS": [r"\baws\b", r"\bamazon web services\b"],
    "Azure": [r"\bazure\b"],
    "GCP": [r"\bgcp\b", r"\bgoogle cloud\b"],
    "Git": [r"\bgit\b", r"\bgithub\b", r"\bgitlab\b"],
    "CI/CD": [r"\bci/cd\b", r"\bgithub actions\b", r"\bjenkins\b"],
    "Linux": [r"\blinux\b", r"\bubuntu\b", r"\bbash\b"],
    "REST API": [r"\brest\s*api\b", r"\brestful\b", r"\bopenapi\b"],
    "GraphQL": [r"\bgraphql\b"],
    "Three.js / WebGL": [r"\bthree\.?js\b", r"\bwebgl\b", r"\bglsl\b"],
    "GSAP": [r"\bgsap\b"],
    "Vite": [r"\bvite\b"],
    "Testing": [r"\bjest\b", r"\bpytest\b", r"\bcypress\b", r"\bplaywright\b", r"\bvitest\b"],
    "AI / LLM": [r"\bllm\b", r"\bopenai\b", r"\blangchain\b", r"\brag\b", r"\bmachine learning\b", r"\bdeep learning\b"],
    "Data / Pandas": [r"\bpandas\b", r"\bnumpy\b", r"\bpower\s*bi\b", r"\btableau\b"],
    "Cybersecurity": [r"\bciberseguridad\b", r"\bcybersecurity\b", r"\bpentesting\b", r"\bowasp\b", r"\bsiem\b"],
    "Figma / UI": [r"\bfigma\b", r"\bui/ux\b", r"\bux/ui\b"],
    "Agile / Scrum": [r"\bscrum\b", r"\bagile\b", r"\bkanban\b"],
    "Inglés": [r"\bingl[eé]s\b", r"\benglish\b", r"\bb2\b", r"\bc1\b", r"\bc2\b"],
}

STOPWORDS = {
    "de", "la", "el", "en", "y", "a", "los", "las", "del", "con", "para", "por", "un", "una",
    "que", "se", "su", "al", "es", "como", "más", "o", "the", "and", "to", "of", "in", "for",
    "with", "on", "is", "are", "as", "at", "by", "an", "be", "this", "that", "from", "or", "we",
    "you", "will", "have", "has", "experience", "experiencia", "trabajo", "equipo", "team",
    "años", "years", "empresa", "company", "puesto", "role", "buscamos", "desarrollo",
}


def extract_text_from_pdf(file_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages).strip()


def extract_skills(text: str) -> list[str]:
    lowered = text.lower()
    found: list[str] = []
    for skill, patterns in SKILL_PATTERNS.items():
        if any(re.search(pat, lowered) for pat in patterns):
            found.append(skill)
    return found


def detect_seniority(text: str) -> str:
    lowered = text.lower()
    if re.search(r"\b(senior|sr\.|tech\s+lead|team\s+lead|architect|principal)\b", lowered) or any(
        k in lowered for k in ["+5 años", "5+ years", "6+ years"]
    ):
        return "senior"
    if re.search(r"\b(2|3|4)\s*\+?\s*(años|years)\b", lowered):
        return "mid"
    if re.search(r"\b(junior|jr\.|prácticas|intern|trainee|becario)\b", lowered) or any(
        k in lowered for k in ["0-2 años"]
    ):
        return "junior"
    return "mid"


def extract_keywords(text: str, skills: list[str], top_n: int = 8) -> list[str]:
    # Prioritize top skills as search keywords, plus frequent meaningful words
    keywords = list(skills[:5])
    tokens = re.findall(r"[a-zA-ZáéíóúñÁÉÍÓÚÑ0-9\+\.#]{3,}", text.lower())
    counts = Counter(t for t in tokens if t not in STOPWORDS and not t.isdigit())
    for word, _ in counts.most_common(15):
        if len(keywords) >= top_n:
            break
        if not any(word in k.lower() for k in keywords):
            keywords.append(word)
    return keywords[:top_n]


def parse_cv_text(text: str) -> dict:
    cleaned = re.sub(r"\s+", " ", text).strip()
    skills = extract_skills(text)
    seniority = detect_seniority(text)
    keywords = extract_keywords(text, skills)

    if skills:
        summary = f"Perfil {seniority.upper()} con {len(skills)} tecnologías detectadas: {', '.join(skills[:6])}."
    else:
        summary = f"Perfil {seniority.upper()} procesado ({len(cleaned.split())} palabras)."

    return {
        "raw_text": text.strip(),
        "skills": skills,
        "keywords": keywords,
        "seniority": seniority,
        "summary": summary,
    }
