'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { USERS } from '../lib/supabase';

export default function Login() {
  const router = useRouter();
  const [selected, setSelected] = useState(null);
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function login() {
    setBusy(true); setError('');
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: selected, password, remember }),
    });
    setBusy(false);
    if (res.ok) router.push('/dashboard');
    else setError('Şifre hatalı, tekrar deneyin.');
  }

  return (
    <div className="container" style={{ paddingTop: 48, maxWidth: 420 }}>
      <div style={{ textAlign: 'center', marginBottom: 32 }}>
        <img src="/logo.png" alt="TMS Teknoloji Yönetim Sistemleri" style={{ width: 110, height: 110, borderRadius: 26 }} />
        <h1 className="h1" style={{ marginTop: 16, fontSize: 26 }}>TMS Teknoloji Yönetim Sistemleri</h1>
        <p className="muted" style={{ marginTop: 6 }}>Devam etmek için kullanıcını seç</p>
      </div>

      {USERS.map((u) => (
        <div key={u}>
          <button
            className="list-item"
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', color: 'inherit' }}
            onClick={() => { setSelected(selected === u ? null : u); setPassword(''); setError(''); setShowPass(false); }}
          >
            <div className="avatar">{u[0]}</div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>{u}</div>
            <div style={{ marginLeft: 'auto', color: 'var(--muted)' }}>{selected === u ? '▴' : '▾'}</div>
          </button>
          {selected === u && (
            <div className="card" style={{ marginTop: -4, marginBottom: 14 }}>
              <label className="label" style={{ marginTop: 0 }}>Şifre</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input" type={showPass ? 'text' : 'password'} value={password} autoFocus
                  style={{ paddingRight: 48 }}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && password && login()}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={showPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', fontSize: 20, padding: 8, color: 'var(--muted)' }}
                >
                  {showPass ? '🙈' : '👁'}
                </button>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 14, color: 'var(--muted)', cursor: 'pointer' }}>
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: 'var(--blue)' }} />
                Beni hatırla
              </label>
              {error && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{error}</p>}
              <button className="btn" style={{ marginTop: 12 }} disabled={!password || busy} onClick={login}>
                {busy ? <span className="spinner" /> : 'Giriş yap'}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
