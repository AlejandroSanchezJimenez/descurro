import React, { useState } from 'react';
import { ExternalLink, Scale, Search, Star, Trash2 } from 'lucide-react';
import {
  deleteCompanyReview,
  normalizeCompanyKey,
  REVIEW_PLATFORMS,
} from '../lib/companyPlatforms';
import type { CompanyReview, JobOffer } from '../types';

interface CompanyCompareViewProps {
  reviews: Record<string, CompanyReview>;
  savedJobs: JobOffer[];
  onInspectCompany: (companyName: string) => void;
  onRefreshReviews: () => void;
}

const VERDICT_LABEL: Record<CompanyReview['verdict'], { text: string; cls: string }> = {
  top: { text: 'Top', cls: 'high' },
  neutral: { text: 'Normal', cls: 'mid' },
  avoid: { text: 'Evitar', cls: 'low' },
};

export const CompanyCompareView: React.FC<CompanyCompareViewProps> = ({
  reviews,
  savedJobs,
  onInspectCompany,
  onRefreshReviews,
}) => {
  const [quickCompany, setQuickCompany] = useState('');

  const handleQuickLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCompany.trim()) return;
    onInspectCompany(quickCompany.trim());
    setQuickCompany('');
  };

  // Merge researched companies + companies from saved/applied jobs
  const companyMap = new Map<
    string,
    {
      name: string;
      review?: CompanyReview;
      jobs: JobOffer[];
    }
  >();

  for (const rev of Object.values(reviews)) {
    companyMap.set(rev.companyKey, {
      name: rev.companyName,
      review: rev,
      jobs: [],
    });
  }

  for (const job of savedJobs) {
    const name = job.company?.trim();
    if (!name) continue;
    const key = normalizeCompanyKey(name);
    const existing = companyMap.get(key);
    if (existing) {
      existing.jobs.push(job);
    } else {
      companyMap.set(key, { name, jobs: [job] });
    }
  }

  const entries = [...companyMap.values()].sort((a, b) => {
    const rA = a.review?.rating ?? 0;
    const rB = b.review?.rating ?? 0;
    if (rB !== rA) return rB - rA;
    return b.jobs.length - a.jobs.length;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>
              <Scale size={18} /> Comparador de empresas
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
              Consulta cualquier empresa en Glassdoor, Indeed, Levels.fyi, Comparably, Kununu y
              LinkedIn, y guarda tus notas para compararlas lado a lado.
            </p>
          </div>
          <form onSubmit={handleQuickLookup} style={{ display: 'flex', gap: 8 }}>
            <input
              value={quickCompany}
              onChange={(e) => setQuickCompany(e.target.value)}
              placeholder="Buscar empresa (ej. Cabify)..."
              style={{
                background: '#faf8f5',
                border: '1px solid var(--border)',
                borderRadius: 999,
                padding: '8px 14px',
                fontSize: '0.85rem',
                minWidth: 220,
              }}
            />
            <button type="submit" className="btn btn-primary">
              <Search size={15} /> Investigar
            </button>
          </form>
        </div>
      </section>

      {entries.length === 0 ? (
        <div className="empty-state">
          <h3>Aún no hay empresas para comparar</h3>
          <p style={{ color: 'var(--muted)', margin: 0, lineHeight: 1.55 }}>
            Pulsa <strong>Investigar empresa</strong> en cualquier oferta (o escribe arriba el
            nombre de una empresa) para abrirla en Glassdoor y guardar tu valoración.
          </p>
        </div>
      ) : (
        <div className="saved-list">
          {entries.map((entry) => {
            const rev = entry.review;
            const verdict = rev ? VERDICT_LABEL[rev.verdict] : null;
            const bestMatch = entry.jobs.reduce((m, j) => Math.max(m, j.match_score), 0);

            return (
              <div key={entry.name} className="saved-card">
                <div className="card-header">
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                      {entry.name}
                    </h3>
                    {entry.jobs.length > 0 && (
                      <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                        {entry.jobs.length} oferta{entry.jobs.length > 1 ? 's' : ''} guardada
                        {entry.jobs.length > 1 ? 's' : ''} · {bestMatch}% afín
                      </span>
                    )}
                  </div>
                  {rev?.rating ? (
                    <div className={`match-pill ${verdict?.cls ?? 'mid'}`}>
                      <Star size={13} /> {rev.rating.toFixed(1)}
                    </div>
                  ) : (
                    <span className="source-pill">Sin valorar</span>
                  )}
                </div>

                {verdict && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className={`match-pill ${verdict.cls}`} style={{ padding: '3px 10px', fontSize: '0.75rem' }}>
                      {verdict.text}
                    </span>
                    {rev?.salaryRange && (
                      <span className="meta-chip">{rev.salaryRange}</span>
                    )}
                  </div>
                )}

                {rev?.pros && (
                  <div style={{ fontSize: '0.82rem', color: '#15803d', background: 'var(--like-bg)', padding: '6px 10px', borderRadius: 10 }}>
                    <strong>Pros:</strong> {rev.pros}
                  </div>
                )}
                {rev?.cons && (
                  <div style={{ fontSize: '0.82rem', color: '#b91c1c', background: 'var(--nope-bg)', padding: '6px 10px', borderRadius: 10 }}>
                    <strong>Contras:</strong> {rev.cons}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  {REVIEW_PLATFORMS.slice(0, 4).map((p) => (
                    <a
                      key={p.id}
                      href={p.buildUrl(entry.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-btn"
                      style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                    >
                      {p.name} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>

                <div className="card-footer" style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                    onClick={() => onInspectCompany(entry.name)}
                  >
                    {rev ? 'Editar notas' : 'Añadir notas'}
                  </button>
                  {rev && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '7px 10px', color: 'var(--nope)' }}
                      onClick={() => {
                        deleteCompanyReview(rev.companyKey);
                        onRefreshReviews();
                      }}
                      title="Eliminar valoración"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
