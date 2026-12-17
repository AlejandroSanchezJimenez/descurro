const SKILL_PATTERNS: Record<string, RegExp[]> = {
  Python: [/\bpython\b/i],
  JavaScript: [/\bjavascript\b/i, /\bjs\b/i, /\becmascript\b/i],
  TypeScript: [/\btypescript\b/i, /\bts\b/i],
  React: [/\bReact(?:\.js|JS| Native)?\b/, /\breact(?:\.js|js| native)\b/i],
  'Next.js': [/\bnext(?:\.js|js)\b/i, /\bssr\b/i],
  Vue: [/\bvue(?:\.js|js)?\b/i, /\bnuxt\b/i],
  Angular: [/\bangular\b/i],
  Svelte: [/\bsvelte(?:kit)?\b/i],
  Astro: [/\bAstro\b/, /\bastrojs\b/i],
  'HTML/CSS': [/\bhtml5?\b/i, /\bcss3?\b/i, /\bsass\b/i, /\bscss\b/i],
  'Tailwind CSS': [/\btailwind(?:css)?\b/i],
  'Node.js': [/\bnode(?:\.js|js)\b/i],
  FastAPI: [/\bfastapi\b/i],
  Django: [/\bdjango\b/i],
  Flask: [/\bflask\b/i],
  Express: [/\bExpress(?:\.js|js)?\b/, /\bexpress\.?js\b/i, /\bnestjs\b/i],
  Java: [/\bjava\b(?!script)/i],
  'Spring Boot': [/\bspring\s*boot\b/i, /\bspring\b/i],
  'C# / .NET': [/\bc#\b/i, /\.net\b/i, /\bdotnet\b/i],
  Go: [/\bgolang\b/i],
  Rust: [/\bRust\b/, /\brustlang\b/i],
  PHP: [/\bphp\b/i, /\blaravel\b/i, /\bsymfony\b/i],
  SQL: [/\bsql\b/i, /\bpostgresql\b/i, /\bpostgres\b/i, /\bmysql\b/i, /\bsqlite\b/i, /\bbbdd\b/i],
  MongoDB: [/\bmongodb\b/i, /\bmongo\b/i, /\bnosql\b/i],
  Redis: [/\bredis\b/i],
  Docker: [/\bdocker\b/i, /\bcontenedores\b/i],
  Kubernetes: [/\bkubernetes\b/i, /\bk8s\b/i, /\bhelm\b/i],
  Terraform: [/\bterraform\b/i, /\biac\b/i],
  AWS: [/\baws\b/i, /\bamazon web services\b/i],
  Azure: [/\bazure\b/i],
  GCP: [/\bgcp\b/i, /\bgoogle cloud\b/i],
  Git: [/\bgit\b/i, /\bgithub\b/i, /\bgitlab\b/i],
  'CI/CD': [/\bci\/cd\b/i, /\bgithub actions\b/i, /\bjenkins\b/i],
  Linux: [/\blinux\b/i, /\bubuntu\b/i, /\bbash\b/i],
  'REST API': [/\brest\s*api\b/i, /\brestful\b/i, /\bopenapi\b/i, /\bswagger\b/i],
  GraphQL: [/\bgraphql\b/i],
  'Three.js / WebGL': [/\bthree\.?js\b/i, /\bwebgl\b/i, /\bglsl\b/i],
  GSAP: [/\bgsap\b/i],
  Vite: [/\bvite\b/i],
  Testing: [/\bjest\b/i, /\bpytest\b/i, /\bcypress\b/i, /\bplaywright\b/i, /\bvitest\b/i],
  'AI / LLM': [/\bllm\b/i, /\bopenai\b/i, /\blangchain\b/i, /\brag\b/i, /\bmachine learning\b/i, /\bdeep learning\b/i],
  'Data / Pandas': [/\bpandas\b/i, /\bnumpy\b/i, /\bpower\s*bi\b/i, /\btableau\b/i],
  Cybersecurity: [/\bciberseguridad\b/i, /\bcybersecurity\b/i, /\bpentesting\b/i, /\bowasp\b/i, /\bsiem\b/i],
  'Figma / UI': [/\bfigma\b/i, /\bui\/ux\b/i, /\bux\/ui\b/i],
  'Agile / Scrum': [/\bscrum\b/i, /\bagile\b/i, /\bkanban\b/i],
  Inglés: [/\bingl[eé]s\b/i, /\benglish\b/i, /\bb2\b/i, /\bc1\b/i, /\bc2\b/i],
};

export const STOPWORDS = new Set([
  'de', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'del', 'con', 'para', 'por', 'un', 'una',
  'que', 'se', 'su', 'al', 'es', 'como', 'más', 'o', 'the', 'and', 'to', 'of', 'in', 'for',
  'with', 'on', 'is', 'are', 'as', 'at', 'by', 'an', 'be', 'this', 'that', 'from', 'or', 'we',
  'you', 'will', 'have', 'has', 'experience', 'experiencia', 'trabajo', 'equipo', 'team',
  'años', 'years', 'empresa', 'company', 'puesto', 'role', 'buscamos', 'desarrollo',
]);

export async function extractTextFromFile(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return file.text();
  }

  // Lazy-load pdfjs-dist only when a PDF is actually uploaded
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push(strings.join(' '));
  }
  return pages.join('\n').trim();
}

export function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const [skill, patterns] of Object.entries(SKILL_PATTERNS)) {
    if (patterns.some((pat) => pat.test(text))) {
      found.push(skill);
    }
  }
  return found;
}

export function extractYearsOfExperience(text: string): number | null {
  const matches = [
    ...text.matchAll(
      /(?:at\s+least\s+|minimum\s+|min\.?\s+|mínimo\s+)?(\d{1,2})\s*(?:[-–a]\s*\d{1,2})?\s*\+?\s*(?:años|years'?|yrs)(?:\s+de\s+experiencia|\s+of\s+experience)?/gi
    ),
  ];
  if (matches.length === 0) return null;
  const nums = matches.map((m) => Number(m[1])).filter((n) => n > 0 && n <= 20);
  return nums.length ? Math.min(...nums) : null;
}

export function formatExperienceBadge(title: string, description: string): string | null {
  const full = `${title} ${description}`;
  const rangeMatch = full.match(
    /(\d{1,2})\s*[-–a]\s*(\d{1,2})\s*(?:años|years'?|yrs)/i
  );
  if (rangeMatch) {
    return `${rangeMatch[1]}–${rangeMatch[2]} años exp.`;
  }
  const minYears = extractYearsOfExperience(full);
  if (minYears !== null) {
    return `Mín. ${minYears} ${minYears === 1 ? 'año' : 'años'} exp.`;
  }
  const lowered = full.toLowerCase();
  if (/\b(junior|jr\.|trainee|intern|prácticas|becario)\b/.test(lowered)) {
    return 'Junior (0–1 año)';
  }
  if (/\b(senior|sr\.|staff|principal|lead|architect)\b/.test(lowered)) {
    return 'Senior (+5 años)';
  }
  return null;
}

export function detectLanguage(text: string): 'es' | 'en' | 'other' {
  const lowered = ` ${text.toLowerCase()} `;
  const otherHits = (
    lowered.match(
      /\s(het|een|van|voor|met|wij|jaren|ervaring|ontwikkelaar|medewerker|werken|zoeken|und|für|mit|wir|suchen|jahre|erfahrung|entwickler|kenntnisse|aufgaben|nous|avec|pour|vous|recherche|expérience|ans)\s/g
    ) ?? []
  ).length;
  const esHits = (
    lowered.match(
      /\s(de|para|con|requisitos|experiencia|buscamos|trabajo|remoto|años|empresa|desarrollador|conocimientos|valorable)\s/g
    ) ?? []
  ).length;
  const enHits = (
    lowered.match(
      /\s(the|and|with|for|requirements|experience|looking|remote|years|team|you|will|we|are|developer|engineer)\s/g
    ) ?? []
  ).length;

  if (otherHits >= 3 && otherHits > esHits && otherHits > enHits) {
    return 'other';
  }
  if (esHits === 0 && enHits === 0) {
    return 'other';
  }
  return esHits >= enHits ? 'es' : 'en';
}

export function isAboveUserLevel(
  jobTitle: string,
  jobDesc: string,
  cv: { raw_text: string; seniority: string } | null
): boolean {
  if (!cv) return false;
  const cvSen = cv.seniority || 'mid';
  if (cvSen === 'senior') return false;

  const jobText = `${jobTitle} ${jobDesc}`;
  const jobSen = detectSeniority(jobText);
  const cvYears = extractYearsOfExperience(cv.raw_text) ?? (cvSen === 'junior' ? 1 : 2);
  const jobYears = extractYearsOfExperience(jobText);

  if (cvSen === 'junior') {
    if (jobSen === 'senior') return true;
    if (jobYears !== null && jobYears >= 3) return true;
    return false;
  }

  // Mid (e.g. 2 years): block Senior/Staff/Principal titles or >= cvYears + 3 (e.g. >= 5 years)
  if (/\b(senior|sr\.|staff|principal|lead|architect|head\s+of|vp)\b/i.test(jobTitle)) {
    return true;
  }
  if (jobYears !== null && jobYears >= cvYears + 3) {
    return true;
  }
  return false;
}

export function detectModality(location: string, text: string): 'remote' | 'onsite' {
  const combined = `${location} ${text}`.toLowerCase();
  if (/\b(remoto|remote|teletrabajo|anywhere|work from home|wfh)\b/i.test(combined)) {
    return 'remote';
  }
  return 'onsite';
}

export function detectSeniority(text: string): 'junior' | 'mid' | 'senior' {
  const lowered = text.toLowerCase();
  const years = extractYearsOfExperience(text);

  if (
    /\b(senior|sr\.|tech\s+lead|team\s+lead|architect|principal)\b/.test(lowered) ||
    (years !== null && years >= 5)
  ) {
    return 'senior';
  }
  if (years !== null && years >= 2) {
    return 'mid';
  }
  if (
    /\b(junior|jr\.|trainee|intern|prácticas|becario)\b/.test(lowered) ||
    (years !== null && years <= 1)
  ) {
    return 'junior';
  }
  return 'mid';
}

export function extractKeywords(text: string, skills: string[], topN = 8): string[] {
  const keywords = skills.slice(0, 5);
  const tokens = text.toLowerCase().match(/[a-záéíóúñ0-9+.#]{3,}/gi) ?? [];
  const counts = new Map<string, number>();
  for (const t of tokens) {
    if (!STOPWORDS.has(t) && !/^\d+$/.test(t)) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [word] of sorted) {
    if (keywords.length >= topN) break;
    if (!keywords.some((k) => k.toLowerCase().includes(word))) {
      keywords.push(word);
    }
  }
  return keywords.slice(0, topN);
}

export function parseCvText(text: string) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const skills = extractSkills(text);
  const seniority = detectSeniority(text);
  const keywords = extractKeywords(text, skills);

  const summary = skills.length
    ? `Perfil ${seniority.toUpperCase()} con ${skills.length} habilidades: ${skills.slice(0, 5).join(', ')}.`
    : `Perfil ${seniority.toUpperCase()} (${cleaned.split(' ').length} palabras).`;

  return {
    raw_text: text.trim(),
    skills,
    keywords,
    seniority,
    summary,
  };
}

export type RoleFamily =
  | 'fullstack'
  | 'frontend'
  | 'backend'
  | 'mobile'
  | 'devops'
  | 'data'
  | 'qa'
  | 'security'
  | 'general';

export const PERIPHERAL_SKILLS = new Set([
  'Git',
  'Agile / Scrum',
  'Inglés',
  'HTML/CSS',
  'Testing',
  'Linux',
]);

export function detectRoleFamily(text: string): RoleFamily {
  const head = text.slice(0, 350).toLowerCase();
  if (/\b(full[\s-]?stack|fullstack)\b/.test(head)) return 'fullstack';
  if (/\b(front[\s-]?end|frontend|ui\s+engineer|react\s+developer)\b/.test(head)) return 'frontend';
  if (/\b(back[\s-]?end|backend|api\s+engineer)\b/.test(head)) return 'backend';
  if (/\b(mobile|ios|android|flutter|react\s+native)\b/.test(head)) return 'mobile';
  if (/\b(devops|sre|platform\s+engineer|cloud\s+engineer|sysadmin)\b/.test(head)) return 'devops';
  if (/\b(data\s+(scientist|engineer|analyst)|machine\s+learning|ml\s+engineer|bi\s+analyst)\b/.test(head)) {
    return 'data';
  }
  if (/\b(qa\b|quality\s+assurance|test\s+engineer|sdet|automation\s+tester)\b/.test(head)) {
    return 'qa';
  }
  if (/\b(security|ciberseguridad|pentester|soc\s+analyst)\b/.test(head)) return 'security';
  return 'general';
}

export function extractCoreSkills(text: string): string[] {
  const header = text.slice(0, 350);
  const scored: Array<{ skill: string; weight: number }> = [];

  for (const [skill, patterns] of Object.entries(SKILL_PATTERNS)) {
    if (PERIPHERAL_SKILLS.has(skill)) continue;
    let hits = 0;
    for (const pat of patterns) {
      const globalPat = new RegExp(pat.source, pat.flags.includes('g') ? pat.flags : `${pat.flags}g`);
      hits += (text.match(globalPat) ?? []).length;
    }
    if (hits > 0) {
      const inHeader = patterns.some((p) => p.test(header)) ? 3 : 0;
      scored.push({ skill, weight: hits + inHeader });
    }
  }

  return scored
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6)
    .map((s) => s.skill);
}
