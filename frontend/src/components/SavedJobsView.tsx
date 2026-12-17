import React, { useState } from 'react';
import { ExternalLink, MapPin, RotateCcw, Scale, Trash2 } from 'lucide-react';
import type { JobOffer } from '../types';

interface SavedJobsViewProps {
  activeJobs: JobOffer[];
  discardedJobs: JobOffer[];
  onAction: (
    jobId: number,
    action: 'save' | 'apply' | 'interview' | 'offer' | 'discard' | 'undo'
  ) => void;
  onUpdateNotes: (jobId: number, notes: string) => void;
  onInspectCompany: (companyName: string) => void;
}

const STAGE_ACTION: Record<
  'saved' | 'applied' | 'interview' | 'offer',
  'save' | 'apply' | 'interview' | 'offer'
> = {
  saved: 'save',
  applied: 'apply',
  interview: 'interview',
  offer: 'offer',
};

export const SavedJobsView: React.FC<SavedJobsViewProps> = ({
  activeJobs,
  discardedJobs,
  onAction,
  onUpdateNotes,
  onInspectCompany,
}) => {
  const [view, setView] = useState<'active' | 'trash'>('active');
  const [stageFilter, setStageFilter] = useState<string>('all');

  const list =
    view === 'trash'
      ? discardedJobs
      : activeJobs.filter((j) => stageFilter === 'all' || j.status === stageFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minHeight: 0 }}>
      <div
        className="filter-bar"
        style={{ maxWidth: '100%', justifyContent: 'space-between', padding: '8px 14px' }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${view === 'active' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '6px 14px', fontSize: '0.8rem' }}
            onClick={() => setView('active')}
          >
            Candidaturas ({activeJobs.length})
          </button>
          <button
            type="button"
            className={`btn ${view === 'trash' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '6px 14px', fontSize: '0.8rem' }}
            onClick={() => setView('trash')}
          >
            Papelera ({discardedJobs.length})
          </button>
        </div>

        {view === 'active' && (
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filtrar por fase"
          >
            <option value="all">Todas las fases</option>
            <option value="saved">Guardada</option>
            <option value="applied">Aplicada</option>
            <option value="interview">Entrevista</option>
            <option value="offer">Oferta</option>
          </select>
        )}
      </div>

      {list.length === 0 ? (
        <div className="empty-state">
          <h3>
            {view === 'trash'
              ? 'La papelera está vacía'
              : 'No hay candidaturas en esta vista'}
          </h3>
          <p style={{ color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            {view === 'trash'
              ? 'Las ofertas que descartes aparecerán aquí por si quieres recuperar alguna.'
              : 'Desliza a la derecha (o pulsa →) en Explorar para guardar ofertas.'}
          </p>
        </div>
      ) : (
        <div className="saved-list">
          {list.map((job) => {
            const scoreTier =
              job.match_score >= 70 ? 'high' : job.match_score >= 45 ? 'mid' : 'low';

            return (
              <div key={job.id} className="saved-card">
                <div className="card-header">
                  <span className="source-pill">
                    {job.company || 'Empresa'} · {job.source}
                  </span>
                  <div
                    className={`match-pill ${scoreTier}`}
                    style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  >
                    {job.match_score}% afín
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '4px 0 6px', fontSize: '1.02rem', fontWeight: 700 }}>
                    {job.title}
                  </h3>
                  <div className="job-meta" style={{ marginBottom: 4 }}>
                    {job.location && (
                      <span className="meta-chip">
                        <MapPin size={12} /> {job.location}
                      </span>
                    )}
                    {job.salary && <span className="meta-chip">{job.salary}</span>}
                  </div>
                </div>

                {view === 'active' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <select
                      value={job.status}
                      onChange={(e) => {
                        const val = e.target.value as 'saved' | 'applied' | 'interview' | 'offer';
                        onAction(job.id, STAGE_ACTION[val]);
                      }}
                      style={{
                        background: 'var(--surface-soft)',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: '6px 10px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                      }}
                    >
                      <option value="saved">Fase: Guardada</option>
                      <option value="applied">Fase: Aplicada</option>
                      <option value="interview">Fase: En entrevista</option>
                      <option value="offer">Fase: Oferta recibida</option>
                    </select>
                    <input
                      defaultValue={job.notes ?? ''}
                      onBlur={(e) => onUpdateNotes(job.id, e.target.value)}
                      placeholder="Nota rápida (fecha, contacto, estado)..."
                      style={{
                        background: '#faf8f5',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: '7px 10px',
                        fontSize: '0.8rem',
                      }}
                    />
                  </div>
                )}

                <div className="card-footer" style={{ marginTop: 'auto' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '7px 10px' }}
                      onClick={() => onInspectCompany(job.company || 'Empresa')}
                      title="Ver en Glassdoor y comparar"
                    >
                      <Scale size={15} />
                    </button>
                    {view === 'trash' ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '7px 12px', fontSize: '0.8rem', color: 'var(--like)' }}
                        onClick={() => onAction(job.id, 'save')}
                      >
                        <RotateCcw size={14} /> Recuperar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '7px 10px', color: 'var(--nope)' }}
                        onClick={() => onAction(job.id, 'discard')}
                        title="Mover a papelera"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <a
                    href={job.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-btn"
                    style={{ padding: '7px 12px' }}
                  >
                    Abrir <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
