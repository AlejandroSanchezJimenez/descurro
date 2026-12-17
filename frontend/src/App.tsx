import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Compass,
  Heart,
  RefreshCw,
  RotateCcw,
  Scale,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from './api';
import { CompanyCompareModal } from './components/CompanyCompareModal';
import { CompanyCompareView } from './components/CompanyCompareView';
import { CvAndSourcesView } from './components/CvAndSourcesView';
import { SavedJobsView } from './components/SavedJobsView';
import { SwipeCard } from './components/SwipeCard';
import { getAllCompanyReviews } from './lib/companyPlatforms';
import type { AppSettings, CompanyReview, CvProfile, JobOffer } from './types';

type Tab = 'swipe' | 'saved' | 'compare' | 'cv';

export function App() {
  const [tab, setTab] = useState<Tab>('swipe');
  const [cv, setCv] = useState<CvProfile | null>(null);
  const [pendingJobs, setPendingJobs] = useState<JobOffer[]>([]);
  const [activeSavedJobs, setActiveSavedJobs] = useState<JobOffer[]>([]);
  const [discardedJobs, setDiscardedJobs] = useState<JobOffer[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [minScore, setMinScore] = useState(0);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'es' | 'en'>('all');
  const [modalityFilter, setModalityFilter] = useState<'all' | 'remote' | 'onsite'>('all');
  const [onlyMyLevel, setOnlyMyLevel] = useState(true);
  const [lastSwipedId, setLastSwipedId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [inspectCompany, setInspectCompany] = useState<string | null>(null);
  const [syncingAuto, setSyncingAuto] = useState(false);
  const didAutoSync = useRef(false);
  const [companyReviews, setCompanyReviews] = useState<Record<string, CompanyReview>>(() =>
    getAllCompanyReviews()
  );

  const refreshReviews = useCallback(() => {
    setCompanyReviews(getAllCompanyReviews());
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const refreshAll = useCallback(async () => {
    const [cvRes, pendRes, savedRes, appRes, intRes, offRes, discRes, settRes] =
      await Promise.all([
        api.getCv(),
        api.getJobs('pending', minScore, sourceFilter, languageFilter, modalityFilter, onlyMyLevel),
        api.getJobs('saved', 0, 'all'),
        api.getJobs('applied', 0, 'all'),
        api.getJobs('interview', 0, 'all'),
        api.getJobs('offer', 0, 'all'),
        api.getJobs('discarded', 0, 'all'),
        api.getSettings(),
      ]);
    setCv(cvRes.cv);
    setPendingJobs(pendRes.jobs);
    setActiveSavedJobs([
      ...offRes.jobs,
      ...intRes.jobs,
      ...appRes.jobs,
      ...savedRes.jobs,
    ]);
    setDiscardedJobs(discRes.jobs);
    setSettings(settRes);
  }, [minScore, sourceFilter, languageFilter, modalityFilter, onlyMyLevel]);

  useEffect(() => {
    refreshAll().catch((e) => notify((e as Error).message));
  }, [refreshAll, notify]);

  const runJobSync = useCallback(
    async (silentIfEmpty = false) => {
      setSyncingAuto(true);
      try {
        const [cvRes, settRes] = await Promise.all([api.getCv(), api.getSettings()]);
        const prefs = api.getSearchPrefs();
        const defaultSources = ['remotive', 'remoteok', 'arbeitnow', 'jobicy'];
        if (settRes.adzuna_app_id && settRes.adzuna_app_key_configured) {
          defaultSources.push('adzuna');
        }
        const sources = prefs?.sources?.length ? prefs.sources : defaultSources;
        const query = prefs?.query?.trim() || (cvRes.cv?.keywords.slice(0, 2).join(' ') ?? '');
        const location = prefs?.location ?? '';
        const res = await api.syncJobs({ sources, query, location, limit: 40 });
        await refreshAll();
        if (res.added > 0) {
          notify(`¡${res.added} ofertas nuevas encontradas para tu CV!`);
        } else if (!silentIfEmpty) {
          notify('Todo al día: no hay ofertas nuevas ahora mismo.');
        }
      } catch (err) {
        if (!silentIfEmpty) notify((err as Error).message);
      } finally {
        setSyncingAuto(false);
      }
    },
    [refreshAll, notify]
  );

  // Al cargar/recargar la web, si ya hay CV guardado, actualiza la búsqueda automáticamente
  useEffect(() => {
    if (didAutoSync.current) return;
    didAutoSync.current = true;
    api.getCv().then(({ cv: savedCv }) => {
      if (savedCv) {
        runJobSync(true);
      }
    });
  }, [runJobSync]);

  const handleSwipe = useCallback(
    async (action: 'save' | 'discard') => {
      const top = pendingJobs[0];
      if (!top) return;
      setPendingJobs((prev) => prev.slice(1));
      setLastSwipedId(top.id);
      try {
        const res = await api.swipeJob(top.id, action);
        if (action === 'save') {
          setActiveSavedJobs((prev) => [res.job, ...prev]);
        } else {
          setDiscardedJobs((prev) => [res.job, ...prev]);
        }
      } catch (err) {
        notify((err as Error).message);
        await refreshAll();
      }
    },
    [pendingJobs, notify, refreshAll]
  );

  const handleUndo = useCallback(async () => {
    if (!lastSwipedId) return;
    try {
      await api.swipeJob(lastSwipedId, 'undo');
      setLastSwipedId(null);
      await refreshAll();
      notify('Oferta recuperada.');
    } catch (err) {
      notify((err as Error).message);
    }
  }, [lastSwipedId, refreshAll, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (inspectCompany) return;

      // Global tab switching 1-4
      if (e.key === '1') {
        e.preventDefault();
        setTab('swipe');
        return;
      }
      if (e.key === '2') {
        e.preventDefault();
        setTab('saved');
        return;
      }
      if (e.key === '3') {
        e.preventDefault();
        setTab('compare');
        return;
      }
      if (e.key === '4') {
        e.preventDefault();
        setTab('cv');
        return;
      }

      if (tab !== 'swipe') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSwipe('save');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSwipe('discard');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        document.getElementById('active-card-desc')?.scrollBy({ top: 70, behavior: 'smooth' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        document.getElementById('active-card-desc')?.scrollBy({ top: -70, behavior: 'smooth' });
      } else if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === 'g' && pendingJobs[0]) {
        e.preventDefault();
        setInspectCompany(pendingJobs[0].company || 'Empresa');
      } else if ((e.key === 'Enter' || e.key.toLowerCase() === 'o') && pendingJobs[0]?.url) {
        if ((e.target as HTMLElement)?.tagName !== 'BUTTON' && (e.target as HTMLElement)?.tagName !== 'A') {
          window.open(pendingJobs[0].url, '_blank', 'noopener,noreferrer');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, inspectCompany, handleSwipe, handleUndo, pendingJobs]);

  const handleSavedAction = async (
    jobId: number,
    action: 'save' | 'apply' | 'interview' | 'offer' | 'discard' | 'undo'
  ) => {
    await api.swipeJob(jobId, action);
    await refreshAll();
  };

  const handleUpdateNotes = async (jobId: number, notes: string) => {
    await api.updateJobNotes(jobId, notes);
    await refreshAll();
  };

  const handleBulkClean = async () => {
    const res = await api.bulkDiscardLowScore(40);
    if (res.discarded > 0) {
      notify(`${res.discarded} ofertas con menos de 40% movidas a papelera.`);
      await refreshAll();
    } else {
      notify('No hay ofertas pendientes por debajo de 40%.');
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img
            src="./favicon.svg"
            alt="Descurro"
            width={42}
            height={42}
            style={{ borderRadius: 14, boxShadow: '0 6px 16px rgba(255, 90, 95, 0.28)' }}
          />
          <div>
            <h1>Descurro</h1>
            <p>{cv ? cv.summary : 'Descubre ofertas que encajan contigo'}</p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Navegación principal">
          <button
            className={`nav-tab ${tab === 'swipe' ? 'active' : ''}`}
            onClick={() => setTab('swipe')}
            title="Atajo: 1"
          >
            <Compass size={16} /> Explorar
            <span className="badge-count">{pendingJobs.length}</span>
          </button>
          <button
            className={`nav-tab ${tab === 'saved' ? 'active' : ''}`}
            onClick={() => setTab('saved')}
            title="Atajo: 2"
          >
            <Bookmark size={16} /> Guardadas
            <span className="badge-count">{activeSavedJobs.length}</span>
          </button>
          <button
            className={`nav-tab ${tab === 'compare' ? 'active' : ''}`}
            onClick={() => setTab('compare')}
            title="Atajo: 3"
          >
            <Scale size={16} /> Comparar
          </button>
          <button
            className={`nav-tab ${tab === 'cv' ? 'active' : ''}`}
            onClick={() => setTab('cv')}
            title="Atajo: 4"
          >
            <UserCheck size={16} /> Mi perfil
          </button>
        </nav>
      </header>

      <div className="tab-viewport">
      {tab === 'swipe' && (
        <main className="swipe-workspace">
          <div
            className="filter-bar"
            style={{ width: 'auto', maxWidth: '100%', gap: 8, padding: '8px 14px' }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
              Mín: <strong>{minScore}%</strong>
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                style={{ width: 74 }}
              />
            </label>
            <select value={languageFilter} onChange={(e) => setLanguageFilter(e.target.value as 'all' | 'es' | 'en')}>
              <option value="all">Idioma: Todos</option>
              <option value="es">Español</option>
              <option value="en">Inglés</option>
            </select>
            <select value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value as 'all' | 'remote' | 'onsite')}>
              <option value="all">Modalidad: Todas</option>
              <option value="remote">Remoto</option>
              <option value="onsite">Presencial / Híbrido</option>
            </select>
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="all">Portales: Todos</option>
              <option value="adzuna">Adzuna</option>
              <option value="remotive">Remotive</option>
              <option value="remoteok">RemoteOK</option>
              <option value="arbeitnow">Arbeitnow</option>
              <option value="jobicy">Jobicy</option>
              <option value="manual">Manual</option>
            </select>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                fontWeight: 600,
              }}
              title="Ocultar ofertas Senior o que pidan muchos más años que tu CV"
            >
              <input
                type="checkbox"
                checked={onlyMyLevel}
                onChange={(e) => setOnlyMyLevel(e.target.checked)}
              />
              Solo mi nivel
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                padding: '5px 12px',
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
              onClick={handleBulkClean}
              title="Descartar ofertas pendientes por debajo del 40%"
            >
              Limpiar &lt;40%
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                padding: '5px 10px',
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
              onClick={() => runJobSync(false)}
              disabled={syncingAuto}
              title="Buscar ofertas nuevas ahora"
            >
              <RefreshCw size={13} />
            </button>
          </div>

          {pendingJobs.length > 0 ? (
            <>
              <div className="card-stage">
                {pendingJobs
                  .slice(0, 2)
                  .reverse()
                  .map((job, idx, arr) => (
                    <SwipeCard
                      key={job.id}
                      job={job}
                      isTop={idx === arr.length - 1}
                      onSwipe={handleSwipe}
                      onInspectCompany={setInspectCompany}
                    />
                  ))}
              </div>

              <div className="action-dock">
                <button
                  className="dock-btn nope"
                  onClick={() => handleSwipe('discard')}
                  title="Pasar (←)"
                >
                  <X size={26} />
                </button>
                <button
                  className="dock-btn small"
                  onClick={handleUndo}
                  disabled={!lastSwipedId}
                  title="Deshacer (Z)"
                >
                  <RotateCcw size={18} />
                </button>
                <button
                  className="dock-btn like"
                  onClick={() => handleSwipe('save')}
                  title="Guardar oferta (→)"
                >
                  <Heart size={24} />
                </button>
              </div>

              <div className="shortcuts-hint">
                <span>
                  <span className="kbd">←</span> / <span className="kbd">→</span> Pasar / Guardar
                </span>
                <span>
                  <span className="kbd">↑</span> / <span className="kbd">↓</span> Leer
                </span>
                <span>
                  <span className="kbd">G</span> Glassdoor
                </span>
                <span>
                  <span className="kbd">O</span> Abrir
                </span>
                <span>
                  <span className="kbd">Z</span> Deshacer
                </span>
                <span>
                  <span className="kbd">1-4</span> Pestañas
                </span>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <h3>No hay ofertas pendientes</h3>
              <p style={{ color: 'var(--muted)', margin: 0, lineHeight: 1.55 }}>
                Sube tu CV para filtrar lo que mejor encaja contigo, o carga unas ofertas de
                ejemplo para probar el sistema ahora mismo.
              </p>
              <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button className="btn btn-primary" onClick={() => setTab('cv')}>
                  Subir CV y buscar
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={async () => {
                    const res = await api.loadDemoJobs();
                    notify(`${res.added} ofertas de ejemplo cargadas.`);
                    await refreshAll();
                  }}
                >
                  Probar con ejemplos
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {tab === 'saved' && (
        <SavedJobsView
          activeJobs={activeSavedJobs}
          discardedJobs={discardedJobs}
          onAction={handleSavedAction}
          onUpdateNotes={handleUpdateNotes}
          onInspectCompany={setInspectCompany}
        />
      )}

      {tab === 'compare' && (
        <CompanyCompareView
          reviews={companyReviews}
          savedJobs={activeSavedJobs}
          onInspectCompany={setInspectCompany}
          onRefreshReviews={refreshReviews}
        />
      )}

      {tab === 'cv' && (
        <CvAndSourcesView
          cv={cv}
          settings={settings}
          onRefresh={refreshAll}
          onNotify={notify}
          onGoToSwipe={() => setTab('swipe')}
        />
      )}
      </div>

      {inspectCompany && (
        <CompanyCompareModal
          companyName={inspectCompany}
          onClose={() => setInspectCompany(null)}
          onSaved={refreshReviews}
          onNotify={notify}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
