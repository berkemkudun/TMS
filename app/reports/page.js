'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase, DECKS, deckName } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [filter, setFilter] = useState('hepsi');
  const [q, setQ] = useState('');
  const [sev, setSev] = useState('');
  const [st, setSt] = useState('');
  const [dk, setDk] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('filter')) setFilter(sp.get('filter'));
    if (sp.get('st')) setSt(sp.get('st'));
    const u = getUserFromCookie();
    if (!u) return;
    supabase.from('reports').select('*')
      .or(`owner.eq.${u},shared_with.cs.{${u}}`)
      .order('created_at', { ascending: false })
      .then(({ data }) => setReports(data || []));
  }, []);

  const u = typeof document !== 'undefined' ? getUserFromCookie() : null;
  const shown = reports.filter((r) => {
    if (filter === 'benim' && r.owner !== u) return false;
    if (filter === 'paylaşılan' && r.owner === u) return false;
    if (st && r.status !== st) return false;
    if (sev && !(r.findings || []).some((f) => f.severity === sev)) return false;
    if (dk && r.deck !== dk) return false;
    if (q) {
      const hay = `${r.title} ${r.summary} ${r.boat} ${r.location} ${r.deck} ${deckName(r.deck || '')} ${(r.findings || []).map((f) => f.item + ' ' + f.suggestion).join(' ')}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <Shell>
      <h1 className="h1" style={{ marginBottom: 12 }}>Raporlar</h1>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="🔍 Ara: başlık, tekne, konum, bulgu…" style={{ marginBottom: 10 }} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        {['hepsi', 'benim', 'paylaşılan'].map((f) => (
          <button key={f} className="btn secondary"
            style={{ width: 'auto', padding: '8px 14px', fontSize: 13, opacity: filter === f ? 1 : 0.55 }}
            onClick={() => setFilter(f)}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
        <select className="input" style={{ width: 'auto', padding: '8px 10px', fontSize: 13 }} value={sev} onChange={(e) => setSev(e.target.value)}>
          <option value="">Önem: tümü</option>
          <option value="yüksek">Yüksek</option>
          <option value="orta">Orta</option>
          <option value="düşük">Düşük</option>
        </select>
        <select className="input" style={{ width: 'auto', padding: '8px 10px', fontSize: 13 }} value={dk} onChange={(e) => setDk(e.target.value)}>
          <option value="">Bölüm: tümü</option>
          {DECKS.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
        </select>
        <select className="input" style={{ width: 'auto', padding: '8px 10px', fontSize: 13 }} value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="">Durum: tümü</option>
          <option value="açık">Açık</option>
          <option value="tamamlandı">Tamamlandı</option>
        </select>
      </div>
      {shown.length === 0 && <div className="card muted">Sonuç bulunamadı.</div>}
      {shown.map((r) => (
        <a key={r.id} href={`/reports/${r.id}`} className="list-item">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 15 }}>{r.title}</strong>
            <span className={`badge ${r.status === 'tamamlandı' ? 'done' : 'open'}`}>{r.status}</span>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            {[r.deck, r.boat, r.location].filter(Boolean).join(' · ') || r.owner} · {(r.findings || []).length} bulgu · {new Date(r.created_at).toLocaleDateString('tr-TR')}
          </div>
        </a>
      ))}
    </Shell>
  );
}
