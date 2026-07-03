'use client';
import { useEffect, useState } from 'react';
import { supabase, USERS } from '../../lib/supabase';

// Gizli yönetici paneli — menülerde görünmez, adres: /admin
export default function Admin() {
  const [authed, setAuthed] = useState(false);
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    if (sessionStorage.getItem('lr_admin') === '1') { setAuthed(true); }
  }, []);
  useEffect(() => { if (authed) load(); }, [authed]);

  async function login() {
    setErr('');
    const res = await fetch('/api/admin-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pass }),
    });
    if (res.ok) { sessionStorage.setItem('lr_admin', '1'); setAuthed(true); }
    else setErr('Hatalı şifre.');
  }

  async function load() {
    const [projects, reports, messages, settings, logs] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('reports').select('id, title, owner, status, created_at, shared_with, findings').order('created_at', { ascending: false }),
      supabase.from('messages').select('id, from_user, to_user, subject, created_at, read, draft').order('created_at', { ascending: false }).limit(30),
      supabase.from('user_settings').select('*'),
      supabase.from('logs').select('*').order('created_at', { ascending: false }).limit(50),
    ]);
    setData({
      projects: projects.data || [], reports: reports.data || [],
      messages: messages.data || [], settings: settings.data || [], logs: logs.data || [],
    });
  }

  async function resetPassword(name) {
    if (!confirm(`${name} kullanıcısının şifresi varsayılana (${name.toLowerCase().replace('İ','i')}2026) sıfırlansın mı?`)) return;
    await supabase.from('user_settings').update({ password_hash: null }).eq('user_name', name);
    load();
  }
  async function clearLogs() {
    if (!confirm('Tüm hata kayıtları silinsin mi?')) return;
    await supabase.from('logs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    load();
  }

  if (!authed) {
    return (
      <div className="container" style={{ paddingTop: 80, maxWidth: 380 }}>
        <div className="card">
          <h1 className="h1" style={{ marginBottom: 12 }}>🔒 Yönetici paneli</h1>
          <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && login()} placeholder="Yönetici şifresi" autoFocus />
          {err && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{err}</p>}
          <button className="btn" style={{ marginTop: 12 }} onClick={login}>Giriş</button>
        </div>
      </div>
    );
  }

  if (!data) return <div className="container" style={{ paddingTop: 40 }}><div className="card muted">Yükleniyor…</div></div>;

  const openFindings = data.reports.reduce((n, r) => n + (r.findings || []).filter((f) => f.status !== 'çözüldü').length, 0);

  return (
    <div className="container" style={{ paddingTop: 24, maxWidth: 720 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h1 className="h1">🛠 Yönetici paneli</h1>
        <button className="btn secondary" style={{ width: 'auto', padding: '8px 14px', fontSize: 13 }} onClick={load}>↺ Yenile</button>
      </div>

      <div className="stat-grid">
        <div className="card stat"><div className="num">{data.projects.length}</div><div className="lbl">Proje</div></div>
        <div className="card stat"><div className="num">{data.reports.length}</div><div className="lbl">Rapor</div></div>
        <div className="card stat"><div className="num">{openFindings}</div><div className="lbl">Açık bulgu</div></div>
        <div className="card stat"><div className="num">{data.logs.length}</div><div className="lbl">Hata kaydı</div></div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>👥 Kullanıcılar</div>
        {USERS.map((name) => {
          const st = data.settings.find((x) => x.user_name === name);
          return (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--card-border)', flexWrap: 'wrap' }}>
              <b style={{ minWidth: 60 }}>{name}</b>
              <span className="muted" style={{ flex: 1, fontSize: 13 }}>
                {st?.email || 'e-posta girilmemiş'} · şifre: {st?.password_hash ? 'özel' : 'varsayılan'}
              </span>
              {st?.password_hash && (
                <button className="btn secondary" style={{ width: 'auto', padding: '6px 12px', fontSize: 12 }}
                  onClick={() => resetPassword(name)}>Şifre sıfırla</button>
              )}
            </div>
          );
        })}
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ fontWeight: 700 }}>⚠️ Hata kayıtları</div>
          {data.logs.length > 0 && <button className="btn danger" style={{ width: 'auto', padding: '5px 12px', fontSize: 12 }} onClick={clearLogs}>Temizle</button>}
        </div>
        {data.logs.length === 0 && <p className="muted">Kayıtlı hata yok 🎉</p>}
        {data.logs.map((l) => (
          <div key={l.id} style={{ borderLeft: '3px solid var(--danger)', padding: '6px 10px', marginBottom: 8, fontSize: 13 }}>
            <div><b>{l.user_name || '?'}</b> <span className="muted">{new Date(l.created_at).toLocaleString('tr-TR')} · {l.source}</span></div>
            <div style={{ marginTop: 2, wordBreak: 'break-word' }}>{l.message}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>⛵ Projeler</div>
        {data.projects.map((p) => (
          <a key={p.id} href={`/projects/${p.id}`} style={{ display: 'block', padding: '7px 0', borderBottom: '1px solid var(--card-border)', fontSize: 14 }}>
            <b>{p.name}</b> <span className="muted">— {p.owner} · {p.status}{p.workers ? ` · ${p.workers} adam` : ''}</span>
          </a>
        ))}
        {!data.projects.length && <p className="muted">Proje yok.</p>}
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>📄 Tüm raporlar (paylaşımdan bağımsız)</div>
        {data.reports.map((r) => (
          <a key={r.id} href={`/reports/${r.id}`} style={{ display: 'block', padding: '7px 0', borderBottom: '1px solid var(--card-border)', fontSize: 14 }}>
            <b>{r.title}</b> <span className="muted">— {r.owner} · {r.status} · {new Date(r.created_at).toLocaleDateString('tr-TR')}</span>
          </a>
        ))}
        {!data.reports.length && <p className="muted">Rapor yok.</p>}
      </div>

      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 10 }}>✉️ Son mesaj trafiği (içerik gizli)</div>
        {data.messages.map((m) => (
          <div key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--card-border)', fontSize: 13.5 }}>
            {m.from_user} → {m.to_user} · <b>{m.subject}</b>
            <span className="muted"> · {new Date(m.created_at).toLocaleString('tr-TR')}{m.draft ? ' · taslak' : m.read ? ' · okundu' : ' · okunmadı'}</span>
          </div>
        ))}
        {!data.messages.length && <p className="muted">Mesaj yok.</p>}
      </div>
    </div>
  );
}
