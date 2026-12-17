import type { CompanyReview } from '../types';

export interface ReviewPlatform {
  id: string;
  name: string;
  focus: string;
  color: string;
  bg: string;
  buildUrl: (company: string) => string;
}

export const REVIEW_PLATFORMS: ReviewPlatform[] = [
  {
    id: 'glassdoor',
    name: 'Glassdoor',
    focus: 'Reseñas, sueldos y entrevistas',
    color: '#0CAA41',
    bg: '#ECFDF5',
    buildUrl: (company) =>
      `https://www.glassdoor.es/Search/results.htm?keyword=${encodeURIComponent(company)}`,
  },
  {
    id: 'indeed',
    name: 'Indeed Empresas',
    focus: 'Opiniones y ambiente laboral',
    color: '#2557A7',
    bg: '#EFF6FF',
    buildUrl: (company) =>
      `https://es.indeed.com/companies/search?q=${encodeURIComponent(company)}`,
  },
  {
    id: 'levels',
    name: 'Levels.fyi',
    focus: 'Salarios reales y niveles tech',
    color: '#4F46E5',
    bg: '#EEF2FF',
    buildUrl: (company) =>
      `https://www.levels.fyi/companies?searchText=${encodeURIComponent(company)}`,
  },
  {
    id: 'comparably',
    name: 'Comparably',
    focus: 'Cultura, liderazgo y equidad',
    color: '#D97706',
    bg: '#FFFBEB',
    buildUrl: (company) =>
      `https://www.comparably.com/search?q=${encodeURIComponent(company)}`,
  },
  {
    id: 'kununu',
    name: 'Kununu',
    focus: 'Valoraciones en Europa',
    color: '#0D9488',
    bg: '#F0FDFA',
    buildUrl: (company) =>
      `https://www.kununu.com/es/search?q=${encodeURIComponent(company)}`,
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    focus: 'Tamaño, crecimiento y empleados',
    color: '#0A66C2',
    bg: '#EFF6FF',
    buildUrl: (company) =>
      `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(company)}`,
  },
];

const REVIEWS_KEY = 'cv_matcher_company_reviews_v1';

export function normalizeCompanyKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getAllCompanyReviews(): Record<string, CompanyReview> {
  try {
    const raw = localStorage.getItem(REVIEWS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CompanyReview>) : {};
  } catch {
    return {};
  }
}

export function getCompanyReview(companyName: string): CompanyReview | null {
  const key = normalizeCompanyKey(companyName);
  if (!key) return null;
  const all = getAllCompanyReviews();
  return all[key] ?? null;
}

export function saveCompanyReview(review: Omit<CompanyReview, 'companyKey' | 'updatedAt'>): CompanyReview {
  const key = normalizeCompanyKey(review.companyName);
  const all = getAllCompanyReviews();
  const saved: CompanyReview = {
    ...review,
    companyKey: key,
    updatedAt: new Date().toISOString(),
  };
  all[key] = saved;
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(all));
  return saved;
}

export function deleteCompanyReview(companyKey: string): void {
  const all = getAllCompanyReviews();
  delete all[companyKey];
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(all));
}
