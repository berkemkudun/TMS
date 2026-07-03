'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase, deckName } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';

function Bars({ data }) {
  const max = Math.max(1, ...Object.values(data));
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="muted">Veri yok.</p>;
  return entries.map(([k, v]) => (
    <div className="bar-row" key={k}>
      <div className="bar-label">{k}</div>
      <div className="bar-track"><div className="bar-fill" style={{ width: `${(v / max) * 100}%` }}>{v}</div></div>
    </div>
  ));
}

export default function Stats() {
  const [reports, setReports] = useState([]);
  useEffect(() => {
    const u = getUserFromCookie();
    if (!u) return;
    supabase.from('reports').select('*')
      .or(`owner.eq.${u},shared_with.cs.{${u}}`)
      .then(({ data }) => setReports(data || []));
  }, []);

  const findings = reports.flatMap((r) => (r.findings || []).map((f) => ({ ...f, boat: r.boat || 'Belirsiz', deck: r.deck || 'Belirsiz', owner: r.owner })));
  const bySev = {}, byStatus = {}, byBoat = {}, byOwner = {}, byDeck = {};
  findings.forEach((f) => {
    bySev[f.severity || 'orta'] = (bySev[f.severity || 'orta'] || 0) + 1;
    byStatus[f.status || 'bekliyor'] = (byStatus[f.status || 'bekliyor'] || 0) + 1;
    byBoat[f.boat] = (byBoat[f.boat] || 0) + 1;
    byDeck[f.deck] = (byDeck[f.deck] || 0) + 1;
  });
  reports.forEach((r) => { byOwner[r.owner] = (byOwner[r.owner] || 0) + 1; });
  const solved = byStatus['çözüldü'] || 0;
  const rate = findings.length ? Math.round((solved / findings.length) * 100) : 0;

  return (
    <Shell>
      <h1 className="h1" style={{ marginBottom: 14 }}>İstatistikler</h1>
      <div className="stat-grid">
        <div className="card stat"><div className="num">{reports.length}</div><div className="lbl">Toplam rapor</div></div>
        <div className="card stat"><div className="num">{findings.length}</div><div className="lbl">Toplam bulgu</div></div>
        <div className="card stat"><div className="num">{findings.length - solved}</div><div className="lbl">Açık bulgu</div></div>
        <div className="card stat"><div className="num">%{rate}</div><div className="lbl">Çözüm oranı</div></div>
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Önem derecesine göre bulgular</div>
        <Bars data={bySev} />
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Duruma göre bulgular</div>
        <Bars data={byStatus} />
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Bölüme (deck) göre bulgular</div>
        <Bars data={byDeck} />
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Tekneye göre bulgular</div>
        <Bars data={byBoat} />
      </div>
      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Kullanıcıya göre raporlar</div>
        <Bars data={byOwner} />
      </div>
    </Shell>
  );
}
