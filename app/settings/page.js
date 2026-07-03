'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';
import { topicFor } from '../../lib/notify';

const PassInput = ({ value, onChange, shown, onToggle }) => (
  <div style={{ position: 'relative' }}>
    <input className="input" type={shown ? 'text' : 'password'} value={value} style={{ paddingRight: 48 }}
      onChange={onChange} />
    <button type="button" onClick={onToggle} aria-label="Şifreyi göster/gizle"
      style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)',
        background: 'none', border: 'none', fontSize: 18, padding: 8, color: 'var(--muted)' }}>
      {shown ? '🙈' : '👁'}
    </button>
  </div>
);

export default function Settings() {
  const [user, setUser] = useState('');
  const [email, setEmail] = useState('');
  const [saved, setSaved] = useState(false);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [next2, setNext2] = useState('');
  const [passMsg, setPassMsg] = useState(null); // {ok, text}
  const [show, setShow] = useState({});
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const u = getUserFromCookie();
    if (!u) return;
    setUser(u);
    supabase.from('user_settings').select('email').eq('user_name', u).maybeSingle()
      .then(({ data }) => setEmail(data?.email || ''));
  }, []);

  async function saveEmail() {
    setBusy('email'); setSaved(false);
    const { data: existing } = await supabase.from('user_settings').select('password_hash').eq('user_name', user).maybeSingle();
    await supabase.from('user_settings').upsert({
      user_name: user, email: email.trim(),
      ...(existing?.password_hash ? { password_hash: existing.password_hash } : {}),
      updated_at: new Date().toISOString(),
    });
    setBusy(''); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function changePass() {
    setPassMsg(null);
    if (next !== next2) { setPassMsg({ ok: false, text: 'Yeni şifreler birbirini tutmuyor.' }); return; }
    setBusy('pass');
    const res = await fetch('/api/change-password', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, current: cur, next }),
    });
    const data = await res.json();
    setBusy('');
    if (res.ok) { setPassMsg({ ok: true, text: 'Şifren güncellendi ✓' }); setCur(''); setNext(''); setNext2(''); }
    else setPassMsg({ ok: false, text: data.error || 'Bir hata oluştu.' });
  }

  return (
    <Shell>
      <h1 className="h1" style={{ marginBottom: 4 }}>Ayarlar</h1>
      <p className="muted" style={{ marginBottom: 16 }}>Hesap: <b>{user}</b></p>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>📧 E-posta adresin</div>
        <p className="muted" style={{ marginBottom: 8 }}>E-posta bildirimleri (kurulursa) bu adrese gönderilir.</p>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@mail.com" />
        <button className="btn" style={{ marginTop: 10 }} disabled={busy === 'email'} onClick={saveEmail}>
          {busy === 'email' ? <span className="spinner" /> : saved ? '✓ Kaydedildi' : 'Kaydet'}
        </button>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>🔑 Şifre değiştir</div>
        <label className="label" style={{ marginTop: 0 }}>Mevcut şifre</label>
        <PassInput value={cur} onChange={(e) => setCur(e.target.value)} shown={show.c} onToggle={() => setShow({ ...show, c: !show.c })} />
        <label className="label">Yeni şifre</label>
        <PassInput value={next} onChange={(e) => setNext(e.target.value)} shown={show.n} onToggle={() => setShow({ ...show, n: !show.n })} />
        <label className="label">Yeni şifre (tekrar)</label>
        <PassInput value={next2} onChange={(e) => setNext2(e.target.value)} shown={show.n2} onToggle={() => setShow({ ...show, n2: !show.n2 })} />
        {passMsg && <p style={{ color: passMsg.ok ? 'var(--ok)' : 'var(--danger)', fontSize: 13.5, marginTop: 10 }}>{passMsg.text}</p>}
        <button className="btn" style={{ marginTop: 12 }} disabled={!cur || !next || busy === 'pass'} onClick={changePass}>
          {busy === 'pass' ? <span className="spinner" /> : 'Şifreyi değiştir'}
        </button>
      </div>

      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 4 }}>🔔 Telefon bildirimleri</div>
        <p className="muted" style={{ marginBottom: 8 }}>
          App Store / Google Play'den ücretsiz <b>ntfy</b> uygulamasını indir ve "+" ile şu kanala abone ol:
        </p>
        <div className="input" style={{ fontSize: 13, wordBreak: 'break-all', userSelect: 'all' }}>{user ? topicFor(user) : ''}</div>
      </div>
    </Shell>
  );
}
