import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileUp, PlusCircle, Search, Sparkles, Upload } from 'lucide-react';
import { api } from '../api';
import type { AppSettings, CvProfile } from '../types';

interface CvAndSourcesViewProps {
  cv: CvProfile | null;
  settings: AppSettings | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onGoToSwipe: () => void;
}

export const CvAndSourcesView: React.FC<CvAndSourcesViewProps> = ({
  cv,
  settings,
  onRefresh,
  onNotify,
  onGoToSwipe,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [cvText, setCvText] = useState(cv?.raw_text ?? '');
  const [uploading, setUploading] = useState(false);

  const savedPrefs = api.getSearchPrefs();
  const [query, setQuery] = useState(
    savedPrefs?.query ?? cv?.keywords.slice(0, 2).join(' ') ?? 'react typescript'
  );
  const [location, setLocation] = useState(savedPrefs?.location ?? '');
  const [sources, setSources] = useState<string[]>(
    savedPrefs?.sources ?? ['remotive', 'remoteok', 'arbeitnow', 'jobicy']
  );
  const [syncing, setSyncing] = useState(false);

  const [adzunaId, setAdzunaId] = useState(settings?.adzuna_app_id ?? '');
  const [adzunaKey, setAdzunaKey] = useState('');
  const [adzunaCountry, setAdzunaCountry] = useState(settings?.adzuna_country ?? 'es');

  const [manualTitle, setManualTitle] = useState('');
  const [manualCompany, setManualCompany] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualDesc, setManualDesc] = useState('');

  useEffect(() => {
    if (settings) {
      setAdzunaId(settings.adzuna_app_id);
      setAdzunaCountry(settings.adzuna_country);
    }
  }, [settings]);

  useEffect(() => {
    if (cv?.raw_text) {
      setCvText(cv.raw_text);
    }
    const prefs = api.getSearchPrefs();
    if (!prefs && cv?.keywords?.length) {
      setQuery(cv.keywords.slice(0, 2).join(' '));
    }
  }, [cv]);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadCv(file);
      setCvText(res.cv.raw_text);
      if (res.cv.keywords.length) {
        setQuery(res.cv.keywords.slice(0, 2).join(' '));
      }
      onNotify(`CV "${res.cv.filename}" guardado (${res.cv.skills.length} habilidades).`);
      await onRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'No se pudo leer el archivo.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveText = async () => {
    if (!cvText.trim()) {
      onNotify('Pega el texto de tu CV o sube un archivo PDF primero.');
      return;
    }
    setUploading(true);
    try {
      const res = await api.saveCvText({ raw_text: cvText });
      if (res.cv.keywords.length) {
        setQuery(res.cv.keywords.slice(0, 2).join(' '));
      }
      onNotify(
        res.cv.skills.length
          ? `CV guardado (${res.cv.skills.length} habilidades detectadas).`
          : 'CV guardado y analizado.'
      );
      await onRefresh();
    } catch (err) {
      onNotify((err as Error).message || 'Error al analizar el CV.');
    } finally {
      setUploading(false);
    }
  };

  const toggleSource = (src: string) => {
    setSources((prev) =>
      prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src]
    );
  };

  const handleSync = async () => {
    if (sources.length === 0) {
      onNotify('Elige al menos un portal de empleo.');
      return;
    }
    setSyncing(true);
    try {
      const res = await api.syncJobs({
        sources,
        query,
        location,
        limit: 40,
        replacePending: true,
      });
      const errKeys = Object.keys(res.errors);
      if (errKeys.length > 0) {
        onNotify(`Nuevas: ${res.added}. Aviso en ${errKeys.join(', ')}: ${res.errors[errKeys[0]]}`);
      } else {
        onNotify(`¡Listo! ${res.added} ofertas nuevas añadidas.`);
      }
      await onRefresh();
      if (res.added > 0) onGoToSwipe();
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleDemo = async () => {
    const res = await api.loadDemoJobs();
    onNotify(`${res.added} ofertas de ejemplo listas para revisar.`);
    await onRefresh();
    onGoToSwipe();
  };

  const handleSaveSettings = async () => {
    await api.saveSettings({
      adzuna_app_id: adzunaId,
      adzuna_app_key: adzunaKey,
      adzuna_country: adzunaCountry,
    });
    setAdzunaKey('');
    onNotify('Claves de Adzuna guardadas en tu navegador.');
    await onRefresh();
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim() || !manualDesc.trim()) return;
    await api.addManualJob({
      title: manualTitle,
      company: manualCompany,
      location: 'España / Remoto',
      salary: '',
      description: manualDesc,
      url: manualUrl,
    });
    setManualTitle('');
    setManualCompany('');
    setManualUrl('');
    setManualDesc('');
    onNotify('Oferta añadida a tu cola.');
    await onRefresh();
  };

  const availableSources = [
    { id: 'remotive', label: 'Remotive' },
    { id: 'remoteok', label: 'RemoteOK' },
    { id: 'arbeitnow', label: 'Arbeitnow' },
    { id: 'jobicy', label: 'Jobicy' },
    { id: 'adzuna', label: 'Adzuna (España)' },
  ];

  const handleExportBackup = () => {
    const json = api.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cv-matcher-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Copia de seguridad descargada.');
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const res = api.importBackup(text);
      await onRefresh();
      onNotify(`Backup restaurado (${res.jobsCount} ofertas).`);
    } catch {
      onNotify('El archivo de backup no es válido.');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  return (
    <div className="panel-grid">
      {/* CV */}
      <section className="panel">
        <h2>
          <FileUp size={18} /> Tu currículum
        </h2>

        <div
          className="dropzone"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files[0]);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md"
            style={{ display: 'none' }}
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          <p style={{ margin: '0 0 4px', fontWeight: 700 }}>
            {uploading ? 'Leyendo tu CV...' : 'Sube tu CV en PDF o TXT'}
          </p>
          <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
            Haz clic o suelta el archivo aquí (se guarda solo en tu navegador)
          </span>
        </div>

        {cv && (
          <div style={{ background: 'var(--surface-soft)', padding: 14, borderRadius: 14 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, marginBottom: 8 }}>
              {cv.summary}
            </div>
            {cv.skills.length > 0 ? (
              <div className="skills-row" style={{ marginBottom: 0 }}>
                {cv.skills.map((s) => (
                  <span key={s} className="skill-pill matched">
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                No se detectaron tecnologías concretas; se usará el texto completo para puntuar.
              </span>
            )}
          </div>
        )}

        <div className="field">
          <label>O pega el texto de tu CV</label>
          <textarea
            rows={5}
            value={cvText}
            onChange={(e) => setCvText(e.target.value)}
            placeholder="Pega aquí tu experiencia, herramientas e idiomas..."
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={handleSaveText} disabled={uploading}>
          <Sparkles size={16} /> Guardar y analizar CV
        </button>

        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
          }}
        >
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={(e) => handleImportBackup(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '7px 13px', fontSize: '0.8rem' }}
            onClick={handleExportBackup}
          >
            <Download size={14} /> Exportar backup
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '7px 13px', fontSize: '0.8rem' }}
            onClick={() => backupInputRef.current?.click()}
          >
            <Upload size={14} /> Importar backup
          </button>
        </div>
      </section>

      {/* Search & Sources */}
      <section className="panel">
        <h2>
          <Search size={18} /> Buscar ofertas
        </h2>

        <div className="field">
          <label>Qué buscas (ej. react, python, frontend)</label>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Palabras clave del puesto..."
          />
        </div>

        <div className="field">
          <label>Ciudad o modalidad (opcional)</label>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Madrid, Barcelona, Remoto..."
          />
        </div>

        <div className="field">
          <label>Portales</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {availableSources.map((src) => (
              <label
                key={src.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: sources.includes(src.id) ? '#fff5f5' : 'var(--surface-soft)',
                  padding: '7px 12px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  border: sources.includes(src.id)
                    ? '1px solid var(--primary)'
                    : '1px solid transparent',
                }}
              >
                <input
                  type="checkbox"
                  checked={sources.includes(src.id)}
                  onChange={() => toggleSource(src.id)}
                />
                {src.label}
              </label>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={handleSync} disabled={syncing}>
            {syncing ? 'Buscando...' : 'Traer ofertas nuevas'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDemo}>
            Probar con ejemplos
          </button>
        </div>

        <details className="details-box">
          <summary>
            <span>Configurar API de Adzuna (opcional, se guarda en tu navegador)</span>
            <ChevronDown size={16} />
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>App ID</label>
                <input
                  value={adzunaId}
                  onChange={(e) => setAdzunaId(e.target.value)}
                  placeholder="Tu App ID"
                />
              </div>
              <div className="field">
                <label>
                  App Key {settings?.adzuna_app_key_configured ? '(guardada)' : ''}
                </label>
                <input
                  type="password"
                  value={adzunaKey}
                  onChange={(e) => setAdzunaKey(e.target.value)}
                  placeholder="Tu App Key"
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <div className="field" style={{ width: 130 }}>
                <label>País</label>
                <select value={adzunaCountry} onChange={(e) => setAdzunaCountry(e.target.value)}>
                  <option value="es">España (es)</option>
                  <option value="gb">UK (gb)</option>
                  <option value="us">USA (us)</option>
                  <option value="de">Alemania (de)</option>
                </select>
              </div>
              <button type="button" className="btn btn-secondary" onClick={handleSaveSettings}>
                Guardar claves
              </button>
            </div>
          </div>
        </details>

        <details className="details-box">
          <summary>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PlusCircle size={15} /> Pegar una oferta de LinkedIn o InfoJobs
            </span>
            <ChevronDown size={16} />
          </summary>
          <form
            onSubmit={handleManualAdd}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}
          >
            <div className="field">
              <label>Puesto *</label>
              <input
                required
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="ej. Frontend React Developer"
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>Empresa</label>
                <input
                  value={manualCompany}
                  onChange={(e) => setManualCompany(e.target.value)}
                  placeholder="Nombre"
                />
              </div>
              <div className="field">
                <label>Enlace</label>
                <input
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>
            <div className="field">
              <label>Descripción *</label>
              <textarea
                required
                rows={3}
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                placeholder="Pega el texto de la oferta para calcular afinidad..."
              />
            </div>
            <button type="submit" className="btn btn-secondary">
              Añadir a la cola
            </button>
          </form>
        </details>
      </section>
    </div>
  );
};
