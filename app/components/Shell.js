'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getUserFromCookie } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

export default function Shell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [unread, setUnread] = useState(0);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const u = getUserFromCookie();
    if (!u) { router.replace('/'); return; }
    setUser(u);
    const t = localStorage.getItem('lr_theme') || 'dark';
    setTheme(t);
    document.documentElement.dataset.theme = t;

    async function poll() {
      const { count } = await supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('to_user', u).eq('read', false);
      setUnread(count || 0);
    }
    poll();
    const iv = setInterval(poll, 30000);

    // Admin paneli için hata yakalama
    let logged = 0;
    const logErr = (msg, source) => {
      if (logged >= 5) return; // spam koruması
      logged++;
      supabase.from('logs').insert({ user_name: u, message: String(msg).slice(0, 500), source: String(source || '').slice(0, 200) }).then(() => {});
    };
    const onError = (e) => logErr(e.message, e.filename ? `${e.filename}:${e.lineno}` : window.location.pathname);
    const onRej = (e) => logErr(e.reason?.message || e.reason, window.location.pathname);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRej);
    return () => { clearInterval(iv); window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRej); };
  }, [router]);

  function toggleTheme() {
    const t = theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    localStorage.setItem('lr_theme', t);
    document.documentElement.dataset.theme = t;
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    router.replace('/');
  }

  if (!user) return null;

  const tabs = [
    { href: '/dashboard', ico: '◆', label: 'Panel' },
    { href: '/reports', ico: '☰', label: 'Raporlar' },
    { href: '/reports/new', ico: '＋', label: 'Yeni' },
    { href: '/projects', ico: '⛵', label: 'Projeler' },
    { href: '/messages', ico: '✉', label: 'Mesajlar', badge: unread > 0 },
  ];

  return (
    <>
      <div className="topbar">
        <img src="/logo.png" alt="" />
        <span className="brand">TMS Teknoloji Yönetim Sistemleri</span>
        <span className="spacer" />
        <button onClick={toggleTheme} aria-label="Tema değiştir"
          style={{ background: 'none', border: 'none', fontSize: 18, padding: 6 }}>
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <a href="/settings" className="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>⚙ {user}</a>
        <button className="btn secondary" style={{ width: 'auto', padding: '7px 12px', fontSize: 13 }} onClick={logout}>Çıkış</button>
      </div>
      <div className="container">{children}</div>
      <nav className="tabbar">
        {tabs.map((t) => (
          <a key={t.href} href={t.href} className={pathname === t.href ? 'active' : ''} style={{ position: 'relative' }}>
            <span className="ico">{t.ico}</span>
            {t.label}
            {t.badge && <span className="dot" />}
          </a>
        ))}
      </nav>
    </>
  );
}
