import React, { useRef, useState } from 'react';
import { Calendar, Clock, ExternalLink, MapPin, Scale, Star, Wallet } from 'lucide-react';
import { getCompanyReview } from '../lib/companyPlatforms';
import { formatExperienceBadge } from '../lib/cvParser';
import type { JobOffer } from '../types';

interface SwipeCardProps {
  job: JobOffer;
  isTop: boolean;
  onSwipe: (action: 'save' | 'discard') => void;
  onInspectCompany: (companyName: string) => void;
}

const AVATAR_TONES = [
  { bg: '#FFE8E5', fg: '#C2410C' },
  { bg: '#E0F2FE', fg: '#0369A1' },
  { bg: '#DCFCE7', fg: '#15803D' },
  { bg: '#FEF3C7', fg: '#B45309' },
  { bg: '#F3E8FF', fg: '#7E22CE' },
];

function getCompanyTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function formatPublishedDate(raw: string): string {
  if (!raw) return '';
  if (/^\d{9,13}$/.test(raw.trim())) {
    const num = Number(raw.trim());
    const ms = raw.trim().length <= 10 ? num * 1000 : num;
    return new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  }
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  }
  return raw;
}

export const SwipeCard: React.FC<SwipeCardProps> = ({
  job,
  isTop,
  onSwipe,
  onInspectCompany,
}) => {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);

  const scoreTier =
    job.match_score >= 70 ? 'high' : job.match_score >= 45 ? 'mid' : 'low';
  const companyName = job.company || 'Empresa';
  const tone = getCompanyTone(companyName);
  const companyReview = getCompanyReview(companyName);
  const expBadge = formatExperienceBadge(job.title, job.description);

  // Split dense plain text into short, scannable paragraphs
  const descParagraphs = (job.description || 'Sin descripción detallada.')
    .split(/(?:\n+|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ•\-]))/)
    .map((s) => s.trim())
    .filter(Boolean)
    .reduce<string[]>((acc, sentence) => {
      const last = acc[acc.length - 1];
      if (!last || last.length > 150) {
        acc.push(sentence);
      } else {
        acc[acc.length - 1] = `${last} ${sentence}`;
      }
      return acc;
    }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isTop) return;
    if ((e.target as HTMLElement).closest('a, button, .job-desc')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startPos.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !startPos.current) return;
    setOffset({
      x: e.clientX - startPos.current.x,
      y: (e.clientY - startPos.current.y) * 0.35,
    });
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    startPos.current = null;
    if (offset.x > 110) {
      onSwipe('save');
    } else if (offset.x < -110) {
      onSwipe('discard');
    }
    setOffset({ x: 0, y: 0 });
  };

  const likeOpacity = Math.min(Math.max(offset.x / 110, 0), 1);
  const nopeOpacity = Math.min(Math.max(-offset.x / 110, 0), 1);
  const rotation = offset.x * 0.055;

  const style: React.CSSProperties = isTop
    ? {
        transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg)`,
        transition: dragging ? 'none' : 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)',
      }
    : {};

  return (
    <div
      className={`swipe-card ${isTop ? 'active' : 'underlay'}`}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {isTop && (
        <>
          <div className="stamp like" style={{ opacity: likeOpacity }}>
            ME INTERESA
          </div>
          <div className="stamp nope" style={{ opacity: nopeOpacity }}>
            PASAR
          </div>
        </>
      )}

      <div>
        <div className="card-header">
          <div className="company-row">
            <div
              className="company-avatar"
              style={{ backgroundColor: tone.bg, color: tone.fg }}
            >
              {companyName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{companyName}</div>
              <span className="source-pill">Vía {job.source}</span>
            </div>
          </div>

          <div className={`match-pill ${scoreTier}`}>{job.match_score}% afín</div>
        </div>

        <h2 className="job-title">{job.title}</h2>

        <div className="job-meta">
          {expBadge && (
            <span
              className="meta-chip"
              style={{ background: '#fff4ed', color: '#c2410c', fontWeight: 700 }}
            >
              <Clock size={13} /> {expBadge}
            </span>
          )}
          {job.location && (
            <span className="meta-chip">
              <MapPin size={13} /> {job.location}
            </span>
          )}
          {job.salary && (
            <span className="meta-chip">
              <Wallet size={13} /> {job.salary}
            </span>
          )}
          {job.published_at && (
            <span className="meta-chip">
              <Calendar size={13} /> {formatPublishedDate(job.published_at)}
            </span>
          )}
        </div>

        {(job.matched_skills.length > 0 || job.missing_skills.length > 0) && (
          <div className="skills-row">
            {job.matched_skills.slice(0, 5).map((s) => (
              <span key={s} className="skill-pill matched">
                {s}
              </span>
            ))}
            {job.missing_skills.slice(0, 3).map((s) => (
              <span key={s} className="skill-pill missing">
                Falta: {s}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="job-desc" id={isTop ? 'active-card-desc' : undefined}>
        {job.match_summary && <div className="fit-box">{job.match_summary}</div>}
        {descParagraphs.map((para, idx) => (
          <p key={idx} style={{ margin: idx === descParagraphs.length - 1 ? 0 : '0 0 8px' }}>
            {para}
          </p>
        ))}
      </div>

      <div className="card-footer">
        <button
          type="button"
          className="link-btn"
          style={{ border: 'none', cursor: 'pointer' }}
          onClick={() => onInspectCompany(companyName)}
        >
          <Scale size={14} />
          {companyReview?.rating ? (
            <>
              <Star size={12} color="var(--warn)" /> {companyReview.rating.toFixed(1)}
            </>
          ) : (
            'Glassdoor & más'
          )}
        </button>
        <a
          href={job.url}
          target="_blank"
          rel="noopener noreferrer"
          className="link-btn"
        >
          Abrir oferta <ExternalLink size={14} />
        </a>
      </div>
    </div>
  );
};
