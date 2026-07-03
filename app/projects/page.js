'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [counts, setCounts] = useState({});
  const [name, setName] = useState('');
  const [boat, setBoat] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    const { data: pr } = await supabase.from('projects').select('*').order('created_at', { ascending: false });
    setProjects(pr || []);
    const { data: reps } = await supabase.from('reports').select('project_id, status, findings');
    const c = {};
    (reps || []).forEach((r) => {
      if (!r.project_id) return;
      c[r.project_id] = c[r.project_id] || { reports: 0, open: 0 };
      c[r.project_id].reports++;
      c[r.project_id].open += (r.findings || []).filter((f) => f.status !== 'çözüldü').length;
    });
    setCounts(c);
  }
  useEffect(() => { load(); }, []);

  async function create() {
    if (!name.trim()) return;
    setCreating(true); setError('');
    const { error: e } = await supabase.from('projects')
      .insert({ name: name.trim(), boat: boat.trim(), owner: getUserFromCookie() || 'Bilinmiyor' });
    setCreating(false);
    if (e) {
      setError(e.message.includes('does not exist') || e.message.includes('schema')
        ? 'Projeler tablosu bulunamadı — Supabase SQL Editor\'de update-v3.sql dosyasını çalıştırman gerekiyor.'
        : 'Proje oluşturulamadı: ' + e.message);
      return;
    }
    setName(''); setBoat('');
    load();
  }

  return (
    <Shell>
      <h1 className="h1" style={{ marginBottom: 12 }}>Projeler</h1>

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Yeni proje</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: 2, minWidth: 140 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Proje adı (örn. LR-42 Teslim Öncesi)" />
          <input className="input" style={{ flex: 1, minWidth: 90 }} value={boat} onChange={(e) => setBoat(e.target.value)} placeholder="Tekne" />
          <button className="btn" style={{ width: 'auto' }} disabled={!name.trim() || creating} onClick={create}>
            {creating ? <span className="spinner" /> : 'Oluştur'}
          </button>
        </div>
        {error && <p style={{ color: 'var(--danger)', fontSize: 13.5, marginTop: 10 }}>{error}</p>}
      </div>

      {projects.length === 0 && <div className="card muted">Henüz proje yok.</div>}
      {projects.map((p) => {
        const c = counts[p.id] || { reports: 0, open: 0 };
        return (
          <a key={p.id} href={`/projects/${p.id}`} className="list-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>{p.name}</strong>
              <span className={`badge ${p.status === 'tamamlandı' ? 'done' : 'open'}`}>{p.status}</span>
            </div>
            <div className="muted" style={{ marginTop: 4 }}>
              {[p.boat, `${c.reports} rapor`, `${c.open} açık bulgu`, p.owner].filter(Boolean).join(' · ')}
            </div>
          </a>
        );
      })}
    </Shell>
  );
}
