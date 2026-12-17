import React, { useEffect, useState } from 'react';
import { ExternalLink, Star, X } from 'lucide-react';
import {
  getCompanyReview,
  REVIEW_PLATFORMS,
  saveCompanyReview,
} from '../lib/companyPlatforms';
import type { CompanyReview } from '../types';

interface CompanyCompareModalProps {
  companyName: string;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string) => void;
}

export const CompanyCompareModal: React.FC<CompanyCompareModalProps> = ({
  companyName,
  onClose,
  onSaved,
  onNotify,
}) => {
  const existing = getCompanyReview(companyName);
  const [rating, setRating] = useState<string>(
    existing?.rating !== null && existing?.rating !== undefined ? String(existing.rating) : ''
  );
  const [salaryRange, setSalaryRange] = useState(existing?.salaryRange ?? '');
  const [pros, setPros] = useState(existing?.pros ?? '');
  const [cons, setCons] = useState(existing?.cons ?? '');
  const [verdict, setVerdict] = useState<CompanyReview['verdict']>(
    existing?.verdict ?? 'neutral'
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRating = rating.trim() ? Math.min(5, Math.max(1, Number(rating))) : null;
    saveCompanyReview({
      companyName,
      rating: Number.isFinite(parsedRating) ? parsedRating : null,
      salaryRange: salaryRange.trim(),
      pros: pros.trim(),
      cons: cons.trim(),
      verdict,
    });
    onSaved();
    onNotify(`Valoración de "${companyName}" guardada.`);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="source-pill">Investigar empresa</span>
            <h2 style={{ margin: '6px 0 2px', fontSize: '1.25rem' }}>{companyName}</h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>
              Consulta reseñas, sueldos y entrevistas en Glassdoor y alternativas:
            </p>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="platform-grid">
          {REVIEW_PLATFORMS.map((p) => (
            <a
              key={p.id}
              href={p.buildUrl(companyName)}
              target="_blank"
              rel="noopener noreferrer"
              className="platform-card"
              style={{ backgroundColor: p.bg }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: p.color }}>
                  {p.name}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 2 }}>
                  {p.focus}
                </div>
              </div>
              <ExternalLink size={15} color={p.color} />
            </a>
          ))}
        </div>

        <form onSubmit={handleSave} className="modal-form">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem' }}>
            <Star size={16} color="var(--warn)" /> Tus notas para comparar
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div className="field">
              <label>Nota vista (1 - 5)</label>
              <input
                autoFocus
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="ej. 4.2"
              />
            </div>
            <div className="field">
              <label>Sueldo visto</label>
              <input
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="ej. 35k - 42k"
              />
            </div>
            <div className="field">
              <label>Tu veredicto</label>
              <select
                value={verdict}
                onChange={(e) => setVerdict(e.target.value as CompanyReview['verdict'])}
              >
                <option value="top">Top (Prioritaria)</option>
                <option value="neutral">Normal</option>
                <option value="avoid">Evitar (Red flag)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field">
              <label>Lo bueno (Pros)</label>
              <textarea
                rows={2}
                value={pros}
                onChange={(e) => setPros(e.target.value)}
                placeholder="Buen ambiente, remoto real..."
              />
            </div>
            <div className="field">
              <label>Red flags / Contras</label>
              <textarea
                rows={2}
                value={cons}
                onChange={(e) => setCons(e.target.value)}
                placeholder="Mucha rotación, guardias..."
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary">
              Guardar valoración
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
