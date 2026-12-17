export interface RawJob {
  external_id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  url: string;
  published_at: string;
}

function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export async function fetchRemotiveJobs(query: string, limit = 20): Promise<RawJob[]> {
  const params = new URLSearchParams({ limit: String(Math.min(limit, 50)) });
  if (query.trim()) params.set('search', query.trim());

  const res = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`);
  if (!res.ok) throw new Error(`Remotive HTTP ${res.status}`);
  let data = await res.json();
  let rawList: Record<string, unknown>[] = data.jobs ?? [];

  // Si la búsqueda exacta de varias palabras no devuelve resultados, probamos con la primera palabra clave
  if (rawList.length === 0 && query.trim().includes(' ')) {
    const firstWord = query.trim().split(/\s+/)[0];
    const fallbackParams = new URLSearchParams({
      limit: String(Math.min(limit, 50)),
      search: firstWord,
    });
    const fallbackRes = await fetch(
      `https://remotive.com/api/remote-jobs?${fallbackParams.toString()}`
    );
    if (fallbackRes.ok) {
      data = await fallbackRes.json();
      rawList = data.jobs ?? [];
    }
  }

  return rawList.slice(0, limit).map((item: Record<string, unknown>) => ({
    external_id: String(item.id ?? ''),
    source: 'remotive',
    title: String(item.title ?? 'Sin título'),
    company: String(item.company_name ?? 'Empresa'),
    location: String(item.candidate_required_location ?? 'Remoto'),
    salary: String(item.salary ?? ''),
    description: stripHtml(String(item.description ?? '')).slice(0, 2200),
    url: String(item.url ?? ''),
    published_at: String(item.publication_date ?? ''),
  }));
}

export async function fetchArbeitnowJobs(
  query: string,
  location: string,
  limit = 20
): Promise<RawJob[]> {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
  if (!res.ok) throw new Error(`Arbeitnow HTTP ${res.status}`);
  const data = await res.json();

  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const locTerm = location.trim().toLowerCase();

  const jobs: RawJob[] = [];
  for (const item of data.data ?? []) {
    const title = String(item.title ?? '');
    const desc = stripHtml(String(item.description ?? ''));
    let loc = String(item.location ?? 'Europa / Remoto');
    if (item.remote) loc = loc ? `${loc} (Remoto)` : 'Remoto';

    const tags = Array.isArray(item.tags) ? item.tags.join(' ') : '';
    const haystack = `${title} ${desc} ${tags}`.toLowerCase();

    if (terms.length > 0 && !terms.some((t) => haystack.includes(t))) continue;
    if (locTerm && !loc.toLowerCase().includes(locTerm) && !locTerm.includes('remoto')) continue;

    jobs.push({
      external_id: String(item.slug ?? item.url ?? ''),
      source: 'arbeitnow',
      title,
      company: String(item.company_name ?? 'Empresa'),
      location: loc,
      salary: '',
      description: desc.slice(0, 2200),
      url: String(item.url ?? ''),
      published_at: String(item.created_at ?? ''),
    });
    if (jobs.length >= limit) break;
  }
  return jobs;
}

export async function fetchAdzunaJobs(
  query: string,
  location: string,
  limit: number,
  appId: string,
  appKey: string,
  country = 'es'
): Promise<RawJob[]> {
  if (!appId.trim() || !appKey.trim()) {
    throw new Error('Configura tu App ID y App Key de Adzuna.');
  }

  const params = new URLSearchParams({
    app_id: appId.trim(),
    app_key: appKey.trim(),
    results_per_page: String(Math.min(limit, 50)),
    max_days_old: '14',
    'content-type': 'application/json',
  });
  if (query.trim()) params.set('what', query.trim());
  if (location.trim()) params.set('where', location.trim());

  const res = await fetch(
    `https://api.adzuna.com/v1/api/jobs/${country || 'es'}/search/1?${params.toString()}`
  );
  if (!res.ok) throw new Error(`Adzuna HTTP ${res.status}`);
  const data = await res.json();

  return (data.results ?? []).map((item: Record<string, unknown>) => {
    const salMin = item.salary_min as number | undefined;
    const salMax = item.salary_max as number | undefined;
    let salary = '';
    if (salMin && salMax) {
      salary = `${Math.round(salMin).toLocaleString('es-ES')}€ - ${Math.round(salMax).toLocaleString('es-ES')}€`;
    } else if (salMin) {
      salary = `Desde ${Math.round(salMin).toLocaleString('es-ES')}€`;
    }

    const companyObj = item.company as { display_name?: string } | undefined;
    const locationObj = item.location as { display_name?: string } | undefined;

    return {
      external_id: String(item.id ?? item.redirect_url ?? ''),
      source: 'adzuna',
      title: String(item.title ?? 'Sin título').trim(),
      company: companyObj?.display_name ?? 'Empresa confidencial',
      location: locationObj?.display_name ?? (location || 'España'),
      salary,
      description: String(item.description ?? '').trim(),
      url: String(item.redirect_url ?? ''),
      published_at: String(item.created ?? ''),
    };
  });
}

export async function fetchJobicyJobs(query: string, limit = 20): Promise<RawJob[]> {
  const params = new URLSearchParams({ count: String(Math.min(limit, 50)) });
  if (query.trim()) {
    params.set('tag', query.trim().split(/\s+/)[0]);
  }

  const res = await fetch(`https://jobicy.com/api/v2/remote-jobs?${params.toString()}`);
  if (!res.ok) throw new Error(`Jobicy HTTP ${res.status}`);
  let data = await res.json();
  let list: Record<string, unknown>[] = data.jobs ?? [];

  if (list.length === 0 && query.trim()) {
    const fallbackRes = await fetch(
      `https://jobicy.com/api/v2/remote-jobs?count=50`
    );
    if (fallbackRes.ok) {
      data = await fallbackRes.json();
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      list = (data.jobs ?? []).filter((item: Record<string, unknown>) => {
        const text = `${item.jobTitle ?? ''} ${item.jobDescription ?? ''} ${item.jobExcerpt ?? ''}`.toLowerCase();
        return terms.some((t) => text.includes(t));
      });
    }
  }

  return list.slice(0, limit).map((item) => ({
    external_id: String(item.id ?? item.url ?? ''),
    source: 'jobicy',
    title: String(item.jobTitle ?? 'Sin título'),
    company: String(item.companyName ?? 'Empresa'),
    location: String(item.jobGeo ?? 'Remoto'),
    salary:
      item.annualSalaryMin && item.annualSalaryMax
        ? `${item.annualSalaryMin} - ${item.annualSalaryMax} ${item.salaryCurrency ?? ''}`.trim()
        : '',
    description: stripHtml(String(item.jobDescription ?? item.jobExcerpt ?? '')).slice(0, 2200),
    url: String(item.url ?? ''),
    published_at: String(item.pubDate ?? ''),
  }));
}
