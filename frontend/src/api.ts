import {
  fetchAdzunaJobs,
  fetchArbeitnowJobs,
  fetchJobicyJobs,
  fetchRemoteOkJobs,
  fetchRemotiveJobs,
  type RawJob,
} from './lib/connectors';
import {
  detectLanguage,
  detectModality,
  extractTextFromFile,
  isAboveUserLevel,
  parseCvText,
} from './lib/cvParser';
import { scoreJobAgainstCv } from './lib/matcher';
import type { AppSettings, CvProfile, JobOffer, JobStats } from './types';

const KEYS = {
  CV: 'cv_matcher_cv_v1',
  JOBS: 'cv_matcher_jobs_v1',
  SETTINGS: 'cv_matcher_settings_v1',
  REVIEWS: 'cv_matcher_company_reviews_v1',
  SEARCH_PREFS: 'cv_matcher_search_prefs_v1',
};

export interface SearchPrefs {
  query: string;
  location: string;
  sources: string[];
}

interface StoredSettings {
  adzuna_app_id: string;
  adzuna_app_key: string;
  adzuna_country: string;
}

const ENV_ADZUNA_ID = import.meta.env.VITE_ADZUNA_APP_ID ?? '';
const ENV_ADZUNA_KEY = import.meta.env.VITE_ADZUNA_APP_KEY ?? '';
const ENV_ADZUNA_COUNTRY = import.meta.env.VITE_ADZUNA_COUNTRY || 'es';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function jobSignature(title: string, company: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9áéíóúñ]+/g, ' ')
      .trim();
  return `${norm(company)}::${norm(title)}`;
}

function computeStats(jobs: JobOffer[]): JobStats {
  const stats: JobStats = {
    pending: 0,
    saved: 0,
    discarded: 0,
    applied: 0,
    interview: 0,
    offer: 0,
  };
  for (const j of jobs) {
    stats[j.status] = (stats[j.status] ?? 0) + 1;
  }
  return stats;
}

function rescorePending(cv: CvProfile | null): number {
  const jobs = readJson<JobOffer[]>(KEYS.JOBS, []);
  let count = 0;
  const updated = jobs.map((j) => {
    if (j.status !== 'pending') return j;
    count++;
    return { ...j, ...scoreJobAgainstCv(j, cv) };
  });
  writeJson(KEYS.JOBS, updated);
  return count;
}

function upsertRawJobs(rawList: RawJob[], cv: CvProfile | null): { added: number; skipped: number } {
  const jobs = readJson<JobOffer[]>(KEYS.JOBS, []);
  let nextId = jobs.reduce((max, j) => Math.max(max, j.id), 0) + 1;
  let added = 0;
  let skipped = 0;

  for (const raw of rawList) {
    if (!raw.url) continue;
    // Ignorar ofertas en idiomas no soportados (holandés, alemán, francés, etc.)
    if (detectLanguage(`${raw.title} ${raw.description}`) === 'other') continue;
    const rawSig = jobSignature(raw.title, raw.company);
    const existingIdx = jobs.findIndex(
      (j) =>
        j.url === raw.url ||
        (j.source === raw.source && j.external_id === raw.external_id) ||
        jobSignature(j.title, j.company) === rawSig
    );
    const scoreData = scoreJobAgainstCv(raw, cv);

    if (existingIdx >= 0) {
      if (jobs[existingIdx].status === 'pending') {
        jobs[existingIdx] = { ...jobs[existingIdx], ...scoreData };
      }
      skipped++;
    } else {
      jobs.push({
        id: nextId++,
        ...raw,
        ...scoreData,
        status: 'pending',
        notes: '',
        swiped_at: null,
        created_at: new Date().toISOString(),
      });
      added++;
    }
  }

  writeJson(KEYS.JOBS, jobs);
  return { added, skipped };
}

export const api = {
  async getCv(): Promise<{ cv: CvProfile | null }> {
    return { cv: readJson<CvProfile | null>(KEYS.CV, null) };
  },

  async uploadCv(file: File): Promise<{ cv: CvProfile; rescored_jobs: number }> {
    const text = await extractTextFromFile(file);
    if (!text.trim()) {
      throw new Error('No se pudo extraer texto del archivo.');
    }
    const parsed = parseCvText(text);
    const cv: CvProfile = {
      filename: file.name,
      ...parsed,
      updated_at: new Date().toISOString(),
    };
    writeJson(KEYS.CV, cv);
    const rescored = rescorePending(cv);
    return { cv, rescored_jobs: rescored };
  },

  async saveCvText(payload: {
    raw_text: string;
    filename?: string;
    skills?: string[];
    keywords?: string[];
    seniority?: string;
  }): Promise<{ cv: CvProfile; rescored_jobs: number }> {
    if (!payload.raw_text.trim()) {
      throw new Error('El texto del CV no puede estar vacío.');
    }
    const parsed = parseCvText(payload.raw_text);
    const skills = payload.skills ?? parsed.skills;
    const seniority = payload.seniority ?? parsed.seniority;
    const cv: CvProfile = {
      filename: payload.filename ?? 'CV guardado',
      raw_text: parsed.raw_text,
      skills,
      keywords: payload.keywords ?? parsed.keywords,
      seniority,
      summary: skills.length
        ? `Perfil ${seniority.toUpperCase()} con ${skills.length} habilidades: ${skills.slice(0, 5).join(', ')}.`
        : parsed.summary,
      updated_at: new Date().toISOString(),
    };
    writeJson(KEYS.CV, cv);
    const rescored = rescorePending(cv);
    return { cv, rescored_jobs: rescored };
  },

  async getJobs(
    status = 'pending',
    minScore = 0,
    source = 'all',
    language: 'all' | 'es' | 'en' = 'all',
    modality: 'all' | 'remote' | 'onsite' = 'all',
    onlyMyLevel = false
  ): Promise<{ jobs: JobOffer[]; stats: JobStats }> {
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    const cv = readJson<CvProfile | null>(KEYS.CV, null);
    const seenSigs = new Set<string>();
    const filtered = all.filter((j) => {
      if (j.status !== status) return false;
      if (j.match_score < minScore) return false;
      if (source !== 'all' && j.source !== source) return false;
      const lang = detectLanguage(`${j.title} ${j.description}`);
      if (lang === 'other') return false;
      if (language !== 'all' && lang !== language) {
        return false;
      }
      if (modality !== 'all' && detectModality(j.location, j.description) !== modality) {
        return false;
      }
      if (onlyMyLevel && status === 'pending' && isAboveUserLevel(j.title, j.description, cv)) {
        return false;
      }
      const sig = jobSignature(j.title, j.company);
      if (seenSigs.has(sig)) return false;
      seenSigs.add(sig);
      return true;
    });

    if (status === 'pending') {
      filtered.sort((a, b) => b.match_score - a.match_score || b.id - a.id);
    } else {
      filtered.sort((a, b) => (b.swiped_at ?? '').localeCompare(a.swiped_at ?? '') || b.id - a.id);
    }

    return { jobs: filtered, stats: computeStats(all) };
  },

  async bulkDiscardLowScore(maxScore = 40): Promise<{ discarded: number; stats: JobStats }> {
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    let discarded = 0;
    const now = new Date().toISOString();
    const updated = all.map((j) => {
      if (j.status === 'pending' && j.match_score < maxScore) {
        discarded++;
        return { ...j, status: 'discarded' as const, swiped_at: now };
      }
      return j;
    });
    writeJson(KEYS.JOBS, updated);
    return { discarded, stats: computeStats(updated) };
  },

  async syncJobs(payload: {
    sources: string[];
    query: string;
    location: string;
    limit: number;
    replacePending?: boolean;
  }): Promise<{
    added: number;
    skipped: number;
    query_used: string;
    errors: Record<string, string>;
    stats: JobStats;
  }> {
    const cv = readJson<CvProfile | null>(KEYS.CV, null);
    const settings = readJson<StoredSettings>(KEYS.SETTINGS, {
      adzuna_app_id: ENV_ADZUNA_ID,
      adzuna_app_key: ENV_ADZUNA_KEY,
      adzuna_country: ENV_ADZUNA_COUNTRY,
    });

    const query = payload.query.trim() || (cv?.keywords.slice(0, 2).join(' ') ?? '');
    writeJson<SearchPrefs>(KEYS.SEARCH_PREFS, {
      query,
      location: payload.location.trim(),
      sources: payload.sources,
    });

    // Si es una búsqueda nueva desde Mi perfil, limpia los pendientes anteriores para no mezclar búsquedas
    if (payload.replacePending) {
      const currentJobs = readJson<JobOffer[]>(KEYS.JOBS, []);
      writeJson(
        KEYS.JOBS,
        currentJobs.filter((j) => j.status !== 'pending' || j.source === 'manual')
      );
    }
    let totalAdded = 0;
    let totalSkipped = 0;
    const errors: Record<string, string> = {};

    for (const src of payload.sources) {
      try {
        let fetched: RawJob[] = [];
        if (src === 'remotive') {
          fetched = await fetchRemotiveJobs(query, payload.limit);
        } else if (src === 'arbeitnow') {
          fetched = await fetchArbeitnowJobs(query, payload.location, payload.limit);
        } else if (src === 'jobicy') {
          fetched = await fetchJobicyJobs(query, payload.limit);
        } else if (src === 'remoteok') {
          fetched = await fetchRemoteOkJobs(query, payload.limit);
        } else if (src === 'adzuna') {
          fetched = await fetchAdzunaJobs(
            query,
            payload.location,
            payload.limit,
            settings.adzuna_app_id || ENV_ADZUNA_ID,
            settings.adzuna_app_key || ENV_ADZUNA_KEY,
            settings.adzuna_country || ENV_ADZUNA_COUNTRY
          );
        }
        const res = upsertRawJobs(fetched, cv);
        totalAdded += res.added;
        totalSkipped += res.skipped;
      } catch (err) {
        errors[src] = (err as Error).message || 'Error al conectar';
      }
    }

    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    return {
      added: totalAdded,
      skipped: totalSkipped,
      query_used: query,
      errors,
      stats: computeStats(all),
    };
  },

  async loadDemoJobs(): Promise<{ added: number; stats: JobStats }> {
    const cv = readJson<CvProfile | null>(KEYS.CV, null);
    const demoOffers: RawJob[] = [
      {
        external_id: 'demo-1',
        source: 'adzuna',
        title: 'Frontend Developer (React + TypeScript)',
        company: 'Nébula Digital Madrid',
        location: 'Madrid / Híbrido',
        salary: '32.000€ - 40.000€',
        description:
          'Buscamos desarrollador Frontend con experiencia en React, TypeScript, Vite, Tailwind CSS, consumo de APIs REST y Git. Valoramos conocimientos de Three.js o animaciones web.',
        url: 'https://www.adzuna.es/search?q=react+typescript',
        published_at: 'Hace 1 día',
      },
      {
        external_id: 'demo-2',
        source: 'remotive',
        title: 'Python & FastAPI Backend Engineer',
        company: 'DataPulse Europe',
        location: 'Remoto (España / EU)',
        salary: '38.000€ - 48.000€',
        description:
          'Desarrollo de microservicios en Python con FastAPI, PostgreSQL/SQL, Docker y CI/CD en GitHub Actions. Trabajo 100% remoto con equipo internacional en inglés.',
        url: 'https://remotive.com/remote-jobs/software-dev',
        published_at: 'Hace 2 días',
      },
      {
        external_id: 'demo-3',
        source: 'arbeitnow',
        title: 'Junior Fullstack Developer (React + Node.js)',
        company: 'Vértice Labs',
        location: 'Barcelona / Remoto',
        salary: '24.000€ - 29.000€',
        description:
          'Puesto Junior para trabajar con JavaScript, TypeScript, React, Node.js, Express y MongoDB. Metodología Agile Scrum y mentoría directa.',
        url: 'https://www.arbeitnow.com/',
        published_at: 'Hoy',
      },
      {
        external_id: 'demo-4',
        source: 'adzuna',
        title: 'Senior Java Spring Boot Architect',
        company: 'Banco Ibérico Tech',
        location: 'Madrid',
        salary: '60.000€ - 75.000€',
        description:
          'Arquitectura bancaria en Java 21, Spring Boot, Kubernetes, Oracle SQL y microservicios distribuidos. Imprescindible +6 años de experiencia.',
        url: 'https://www.adzuna.es/search?q=java+senior',
        published_at: 'Hace 3 días',
      },
      {
        external_id: 'demo-5',
        source: 'jobicy',
        title: 'Creative WebGL / Three.js Engineer',
        company: 'Studio Kinetic',
        location: 'Remoto',
        salary: '42.000€ - 55.000€',
        description:
          'Experiencias 3D interactivas con Three.js, WebGL, GLSL Shaders, GSAP, TypeScript y Vite. Ideal para perfiles apasionados por el diseño visual.',
        url: 'https://jobicy.com/',
        published_at: 'Hoy',
      },
    ];

    const res = upsertRawJobs(demoOffers, cv);
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    return { added: res.added, stats: computeStats(all) };
  },

  async addManualJob(payload: {
    title: string;
    company: string;
    location: string;
    salary: string;
    description: string;
    url: string;
  }): Promise<{ added: boolean; job_id: number; stats: JobStats }> {
    const cv = readJson<CvProfile | null>(KEYS.CV, null);
    const extId = crypto.randomUUID().slice(0, 12);
    const raw: RawJob = {
      external_id: extId,
      source: 'manual',
      title: payload.title.trim(),
      company: payload.company.trim() || 'Empresa',
      location: payload.location.trim(),
      salary: payload.salary.trim(),
      description: payload.description.trim(),
      url: payload.url.trim() || `https://cv-matcher.local/offer/${extId}`,
      published_at: 'Hoy',
    };
    const res = upsertRawJobs([raw], cv);
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    const created = all[all.length - 1];
    return { added: res.added > 0, job_id: created?.id ?? 0, stats: computeStats(all) };
  },

  async swipeJob(
    jobId: number,
    action: 'save' | 'discard' | 'apply' | 'interview' | 'offer' | 'undo'
  ): Promise<{ job: JobOffer; stats: JobStats }> {
    const statusMap: Record<typeof action, JobOffer['status']> = {
      save: 'saved',
      discard: 'discarded',
      apply: 'applied',
      interview: 'interview',
      offer: 'offer',
      undo: 'pending',
    };
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    const idx = all.findIndex((j) => j.id === jobId);
    if (idx === -1) throw new Error('Oferta no encontrada.');

    all[idx] = {
      ...all[idx],
      status: statusMap[action],
      swiped_at: action === 'undo' ? null : new Date().toISOString(),
    };
    writeJson(KEYS.JOBS, all);
    return { job: all[idx], stats: computeStats(all) };
  },

  async updateJobNotes(jobId: number, notes: string): Promise<void> {
    const all = readJson<JobOffer[]>(KEYS.JOBS, []);
    const idx = all.findIndex((j) => j.id === jobId);
    if (idx === -1) return;
    all[idx] = { ...all[idx], notes };
    writeJson(KEYS.JOBS, all);
  },

  exportBackup(): string {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        cv: readJson(KEYS.CV, null),
        jobs: readJson(KEYS.JOBS, []),
        reviews: readJson(KEYS.REVIEWS, {}),
      },
      null,
      2
    );
  },

  importBackup(jsonText: string): { jobsCount: number } {
    const data = JSON.parse(jsonText) as {
      cv?: CvProfile | null;
      jobs?: JobOffer[];
      reviews?: Record<string, unknown>;
    };
    if (data.cv !== undefined) writeJson(KEYS.CV, data.cv);
    if (Array.isArray(data.jobs)) writeJson(KEYS.JOBS, data.jobs);
    if (data.reviews && typeof data.reviews === 'object') writeJson(KEYS.REVIEWS, data.reviews);
    return { jobsCount: Array.isArray(data.jobs) ? data.jobs.length : 0 };
  },

  getSearchPrefs(): SearchPrefs | null {
    return readJson<SearchPrefs | null>(KEYS.SEARCH_PREFS, null);
  },

  saveSearchPrefs(prefs: SearchPrefs): void {
    writeJson(KEYS.SEARCH_PREFS, prefs);
  },

  async getSettings(): Promise<AppSettings> {
    const s = readJson<StoredSettings>(KEYS.SETTINGS, {
      adzuna_app_id: ENV_ADZUNA_ID,
      adzuna_app_key: ENV_ADZUNA_KEY,
      adzuna_country: ENV_ADZUNA_COUNTRY,
    });
    return {
      adzuna_app_id: s.adzuna_app_id || ENV_ADZUNA_ID,
      adzuna_app_key_configured: Boolean(s.adzuna_app_key || ENV_ADZUNA_KEY),
      adzuna_country: s.adzuna_country || ENV_ADZUNA_COUNTRY,
    };
  },

  async saveSettings(payload: {
    adzuna_app_id: string;
    adzuna_app_key: string;
    adzuna_country: string;
  }): Promise<{ ok: boolean }> {
    const current = readJson<StoredSettings>(KEYS.SETTINGS, {
      adzuna_app_id: '',
      adzuna_app_key: '',
      adzuna_country: 'es',
    });
    writeJson(KEYS.SETTINGS, {
      adzuna_app_id: payload.adzuna_app_id.trim() || current.adzuna_app_id,
      adzuna_app_key: payload.adzuna_app_key.trim() || current.adzuna_app_key,
      adzuna_country: payload.adzuna_country.trim() || current.adzuna_country || 'es',
    });
    return { ok: true };
  },
};
