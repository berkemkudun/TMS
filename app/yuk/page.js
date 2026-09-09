'use client';
import { useEffect, useState } from 'react';
import YukShell from './YukShell';
import { Alert, Spinner, Empty, tr, wattText } from './ui';
import { supabase } from '../../lib/supabase';
import { listProjects, listDevices, listTemplates, listLocations, friendlyError } from '../../lib/yuk/store';
import { computeProject } from '../../lib/yuk/model';

export default function Dashboard() {
  const [state, setState] = useState({ loading: true });
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [projects, devices, templates, locations] = await Promise.all([
          listProjects(), listDevices(), listTemplates().catch(() => []), listLocations().catch(() => []),
        ]);
        const { data: items } = await supabase
          .from('load_project_items').select('project_id, room_id, qty, snapshot');
        const { data: rooms } = await supabase
          .from('load_project_rooms').select('id, project_id, name, sort_order');

        const per = {};
        let watt = 0, qty = 0;
        for (const p of projects) {
          const t = computeProject(
            (rooms || []).filter((r) => r.project_id === p.id),
            (items || []).filter((i) => i.project_id === p.id)
          ).totals;
          per[p.id] = t; watt += t.watt; qty += t.qty;
        }
        setState({ loading: false, projects, devices, templates, locations, per, watt, qty });
      } catch (e) {
        setErr(friendlyError(e, 'Veriler yüklenemedi'));
        setState({ loading: false });
      }
    })();
  }, []);

  if (state.loading) {
    return <YukShell title="Dashboard"><div className="yk-empty"><Spinner /></div></YukShell>;
  }

  if (err) {
    return (
      <YukShell title="Dashboard">
        <Alert kind="er">{err}</Alert>
        <div className="yk-card">
          <div className="yk-card-h">Kurulum gerekiyor</div>
          <div className="yk-hint">
            Yük listesi modülünün tabloları henüz oluşturulmamış görünüyor. Supabase panelinde{' '}
            <b>SQL Editor → New query</b> açıp depodaki <span className="yk-mono">update-v7.sql</span>{' '}
            dosyasının içeriğini çalıştırın. Ayrıntılı adımlar için{' '}
            <a className="yk-link" href="/yuk/ayarlar">Ayarlar</a> sayfasına bakın.
          </div>
        </div>
      </YukShell>
    );
  }

  const { projects, devices, templates, locations, per } = state;
  const active = projects.filter((p) => p.status === 'devam');
  const recent = projects.slice(0, 6);
  const needsSetup = !devices.length || !projects.length;

  return (
    <YukShell title="Dashboard" subtitle="Proje yük listesi yönetimi"
      actions={<>
        <a className="yk-btn gh" href="/yuk/cihazlar">+ Cihaz</a>
        <a className="yk-btn" href="/yuk/projeler">+ Proje</a>
      </>}>

      <div className="yk-grid yk-g4" style={{ marginBottom: 18 }}>
        <div className="yk-stat"><div className="k">Projeler</div><div className="v">{projects.length}</div>
          <div className="n">{active.length} devam ediyor</div></div>
        <div className="yk-stat"><div className="k">Kütüphanedeki cihaz</div><div className="v">{devices.length}</div>
          <div className="n">{new Set(devices.map((d) => d.brand).filter(Boolean)).size} marka</div></div>
        <div className="yk-stat"><div className="k">Projelerdeki toplam cihaz</div><div className="v">{state.qty}</div>
          <div className="n">{locations.length} kayıtlı mahal</div></div>
        <div className="yk-stat"><div className="k">Toplam kurulu güç</div>
          <div className="v">{state.watt >= 1000 ? tr(state.watt / 1000, 1) : tr(state.watt, 0)}
            <span className="u">{state.watt >= 1000 ? 'kW' : 'W'}</span></div>
          <div className="n">tüm projeler</div></div>
      </div>

      {needsSetup && (
        <div className="yk-card" style={{ marginBottom: 16 }}>
          <div className="yk-card-h">🚀 Hızlı başlangıç</div>
          <ol className="yk-hint" style={{ paddingLeft: 20, lineHeight: 2 }}>
            <li>
              <a className="yk-link" href="/yuk/sablonlar">Excel Şablonları</a> →
              mevcut projelerinizden birinin Excel dosyasını yükleyin. Biçim (renkler, sütunlar,
              genişlikler, fotoğraf sütunu) otomatik okunur.
              {templates.length ? <span className="yk-b ok" style={{ marginLeft: 8 }}>✓ {templates.length} şablon</span> : null}
            </li>
            <li>
              <a className="yk-link" href="/yuk/cihazlar">Cihaz Kütüphanesi</a> →
              kullandığınız cihazları marka/model/fotoğraf/ölçü/yük bilgisiyle bir kez tanımlayın.
              {devices.length ? <span className="yk-b ok" style={{ marginLeft: 8 }}>✓ {devices.length} cihaz</span> : null}
            </li>
            <li>
              <a className="yk-link" href="/yuk/mahaller">Mahaller</a> →
              sık kullandığınız mahalleri hazır listeden ekleyin.
              {locations.length ? <span className="yk-b ok" style={{ marginLeft: 8 }}>✓ {locations.length} mahal</span> : null}
            </li>
            <li>
              <a className="yk-link" href="/yuk/projeler">Projeler</a> →
              proje açın, mahal ekleyin, cihaz seçip adet girin, <b>Excel’e aktar</b> deyin.
            </li>
          </ol>
        </div>
      )}

      <div className="yk-grid yk-g2">
        <div className="yk-card">
          <div className="yk-card-h">Son projeler<span className="grow" />
            <a className="yk-btn gh sm" href="/yuk/projeler">Tümü</a></div>
          {!recent.length ? (
            <Empty icon="📁" title="Henüz proje yok"
              action={<a className="yk-btn" href="/yuk/projeler">İlk projeyi oluştur</a>} />
          ) : (
            <div className="yk-tw" style={{ border: 'none' }}>
              <table className="yk-t">
                <thead><tr><th>Proje</th><th className="num">Mahal</th><th className="num">Cihaz</th><th className="num">Güç</th></tr></thead>
                <tbody>
                  {recent.map((p) => {
                    const t = per[p.id] || {};
                    return (
                      <tr key={p.id} style={{ cursor: 'pointer' }}
                        onClick={() => { window.location.href = `/yuk/projeler/${p.id}`; }}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{p.name}</div>
                          <div className="yk-hint">{[p.client, p.boat].filter(Boolean).join(' · ')}</div>
                        </td>
                        <td className="num">{t.rooms ?? 0}</td>
                        <td className="num">{t.qty ?? 0}</td>
                        <td className="num">{t.watt ? wattText(t.watt) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="yk-card">
          <div className="yk-card-h">Excel şablonları<span className="grow" />
            <a className="yk-btn gh sm" href="/yuk/sablonlar">Yönet</a></div>
          {!templates.length ? (
            <Empty icon="📊" title="Şablon yok"
              action={<a className="yk-btn" href="/yuk/sablonlar">Örnek Excel yükle</a>}>
              Şablon eklenmezse çıktı, uygulamayla gelen TMS standart biçiminde üretilir.
            </Empty>
          ) : (
            <div className="yk-tw" style={{ border: 'none' }}>
              <table className="yk-t">
                <thead><tr><th>Şablon</th><th>Sayfa</th><th className="num">Sütun</th><th></th></tr></thead>
                <tbody>
                  {templates.slice(0, 6).map((t) => (
                    <tr key={t.id}>
                      <td style={{ fontWeight: 600 }}>{t.name}</td>
                      <td style={{ color: 'var(--yk-muted)' }}>{t.spec?.sheetName}</td>
                      <td className="num">{t.spec?.columns?.length}</td>
                      <td>{t.is_default && <span className="yk-b ok">Varsayılan</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </YukShell>
  );
}
