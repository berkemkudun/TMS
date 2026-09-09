'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getUserFromCookie } from '../../lib/auth';

const NAV = [
  { href: '/yuk', ic: '▦', label: 'Dashboard', exact: true },
  { href: '/yuk/projeler', ic: '📁', label: 'Projeler' },
  { href: '/yuk/cihazlar', ic: '🔌', label: 'Cihaz Kütüphanesi' },
  { href: '/yuk/mahaller', ic: '🚪', label: 'Mahaller' },
  { href: '/yuk/sablonlar', ic: '📊', label: 'Excel Şablonları' },
  { href: '/yuk/ayarlar', ic: '⚙', label: 'Ayarlar' },
];

export default function YukShell({ title, subtitle, actions, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState('dark');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const u = getUserFromCookie();
    if (!u) { router.replace('/'); return; }
    setUser(u);
    const t = localStorage.getItem('lr_theme') || 'dark';
    setTheme(t);
    document.documentElement.dataset.theme = t;
  }, [router]);

  useEffect(() => { setOpen(false); }, [pathname]);

  function toggleTheme() {
    const t = theme === 'dark' ? 'light' : 'dark';
    setTheme(t);
    localStorage.setItem('lr_theme', t);
    document.documentElement.dataset.theme = t;
  }

  if (!user) return null;

  const isOn = (n) => (n.exact ? pathname === n.href : pathname.startsWith(n.href));

  return (
    <div className="yk">
      <div className="yk-app">
        {open && <div className="yk-scrim" onClick={() => setOpen(false)} />}
        <aside className={'yk-side' + (open ? ' open' : '')}>
          <div className="yk-brand">
            <img src="/logo.png" alt="" />
            <div>
              <div className="yk-brand-t">Proje Yük Listesi</div>
              <div className="yk-brand-s">TMS Teknoloji</div>
            </div>
          </div>
          <nav className="yk-nav">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className={isOn(n) ? 'on' : ''}>
                <span className="ic">{n.ic}</span>{n.label}
              </a>
            ))}
            <div className="yk-nav-sep">Diğer</div>
            <a href="/dashboard"><span className="ic">↩</span>Rapor uygulaması</a>
          </nav>
          <div className="yk-side-foot">
            <span className="yk-b mu" title="Oturum açan kullanıcı">{user}</span>
            <span style={{ flex: 1 }} />
            <button className="yk-btn gh sm" onClick={toggleTheme} title="Tema değiştir">
              {theme === 'dark' ? '☀' : '🌙'}
            </button>
          </div>
        </aside>

        <main className="yk-main">
          <header className="yk-head">
            <button className="yk-burger" onClick={() => setOpen((v) => !v)} aria-label="Menü">☰</button>
            <div>
              <h1>{title}</h1>
              {subtitle && <div className="sub">{subtitle}</div>}
            </div>
            <span className="grow" />
            {actions}
          </header>
          <div className="yk-body">{children}</div>
        </main>
      </div>
    </div>
  );
}
