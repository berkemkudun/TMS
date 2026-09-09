'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';

export default function Dashboard() {
  const [stats, setStats] = useState({ mine: 0, shared: 0, open: 0, unread: 0 });
  const [recent, setRecent] = useState([]);
  const [reports, setReports] = useState([]);
  const [user, setUser] = useState('');
  const [summary, setSummary] = useState('');
  const [sumBusy, setSumBusy] = useState(false);

  useEffect(() => {
    const u = getUserFromCookie();
    if (!u) return;
    setUser(u);
    (async () => {
      const { data: reps } = await supabase.from('reports').select('*')
        .or(`owner.eq.${u},shared_with.cs.{${u}}`)
        .order('created_at', { ascending: false });
      const { data: msgs } = await supabase.from('messages').select('id')
        .eq('to_user', u).eq('read', false);
      const list = reps || [];
      setReports(list);
      setStats({
        mine: list.filter((r) => r.owner === u).length,
        shared: list.filter((r) => r.owner !== u).length,
        open: list.filter((r) => r.status !== 'tamamlandı').length,
        unread: (msgs || []).length,
      });
      setRecent(list.slice(0, 5));
    })();
  }, []);

  async function getSummary() {
    setSumBusy(true); setSummary('');
    const compact = reports.map((r) => ({
      title: r.title, boat: r.boat, location: r.location, status: r.status, owner: r.owner,
      findings: (r.findings || []).map((f) => ({ item: f.item, severity: f.severity, status: f.status })),
    }));
    const res = await fetch('/api/summary', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reports: compact }),
    });
    const data = await res.json();
    setSummary(data.text || data.error || 'Özet alınamadı.');
    setSumBusy(false);
  }

  return (
    <Shell>
      <h1 className="h1">Merhaba, {user} 👋</h1>
      <p className="muted" style={{ marginTop: 4 }}>TMS Teknoloji Yönetim Sistemleri rapor panelin hazır.</p>

      <div className="stat-grid">
        <a href="/reports?filter=benim" className="card stat"><div className="num">{stats.mine}</div><div className="lbl">Raporlarım</div></a>
        <a href="/reports?filter=paylaşılan" className="card stat"><div className="num">{stats.shared}</div><div className="lbl">Benimle paylaşılan</div></a>
        <a href="/reports?st=açık" className="card stat"><div className="num">{stats.open}</div><div className="lbl">Açık rapor</div></a>
        <a href="/messages" className="card stat"><div className="num">{stats.unread}</div><div className="lbl">Okunmamış mesaj</div></a>
      </div>

      <a href="/yuk" className="list-item" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <span style={{ fontSize: 22 }}>📋</span>
        <span style={{ flex: 1 }}>
          <strong style={{ fontSize: 15 }}>Proje Yük Listesi</strong>
          <div className="muted" style={{ marginTop: 2 }}>
            Cihaz kütüphanesi, mahal bazlı yük listeleri ve standart Excel çıktısı
          </div>
        </span>
        <span className="muted" style={{ fontSize: 20 }}>›</span>
      </a>

      <a href="/reports/new" className="btn" style={{ marginBottom: 12 }}>＋ Fotoğraftan yeni rapor</a>
      <div style={{ display: 'flex', gap: 10, marginBottom: 24 }}>
      <button className="btn secondary" disabled={sumBusy || !reports.length} onClick={getSummary}>
        {sumBusy ? <span className="spinner" /> : '✦ Claude ile durum özeti'}
      </button>
      <a href="/stats" className="btn secondary" style={{ width: 'auto' }}>📊</a>
      </div>

      {summary && (
        <div className="card" style={{ marginBottom: 20, borderLeft: '3px solid var(--blue)' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>✦ Durum özeti</div>
          <p style={{ fontSize: 14.5, lineHeight: 1.6 }}>{summary}</p>
        </div>
      )}

      <h2 style={{ fontSize: 16, marginBottom: 10 }}>Son raporlar</h2>
      {recent.length === 0 && (
        <div className="card muted">Henüz rapor yok. İlk raporunu oluşturmak için yukarıdaki butonu kullan.</div>
      )}
      {recent.map((r) => (
        <a key={r.id} href={`/reports/${r.id}`} className="list-item">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 15 }}>{r.title}</strong>
            <span className={`badge ${r.status === 'tamamlandı' ? 'done' : 'open'}`}>{r.status}</span>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            {[r.boat, r.location].filter(Boolean).join(' · ') || r.owner} · {new Date(r.created_at).toLocaleDateString('tr-TR')}
          </div>
        </a>
      ))}
    </Shell>
  );
}
