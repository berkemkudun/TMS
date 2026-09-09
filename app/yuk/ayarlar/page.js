'use client';
import { useEffect, useState } from 'react';
import YukShell from '../YukShell';
import { Alert, Spinner, useToast, Field, Confirm } from '../ui';
import { supabase } from '../../../lib/supabase';
import { listTemplates, setDefaultTemplate, friendlyError } from '../../../lib/yuk/store';

const TABLES = [
  ['devices', 'Cihaz kütüphanesi'],
  ['load_locations', 'Mahal kütüphanesi'],
  ['excel_templates', 'Excel şablonları'],
  ['load_projects', 'Projeler'],
  ['load_project_rooms', 'Proje mahalleri'],
  ['load_project_items', 'Proje satırları'],
];

export default function SettingsPage() {
  const [checks, setChecks] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [restore, setRestore] = useState(null);
  const toast = useToast();

  async function check() {
    setBusy(true); setErr('');
    const out = {};
    for (const [t] of TABLES) {
      const { count, error } = await supabase.from(t).select('id', { count: 'exact', head: true });
      out[t] = error ? { ok: false, msg: error.message } : { ok: true, count: count ?? 0 };
    }
    setChecks(out);
    try { setTemplates(await listTemplates()); } catch { /* tablo yoksa boş kalsın */ }
    setBusy(false);
  }
  useEffect(() => { check(); }, []);

  const allOk = checks && TABLES.every(([t]) => checks[t]?.ok);

  /** Tüm modül verisini tek JSON dosyası olarak indirir. */
  async function backup() {
    setBusy(true);
    try {
      const data = {};
      for (const [t] of TABLES) {
        const { data: rows, error } = await supabase.from(t).select('*');
        if (error) throw error;
        data[t] = rows;
      }
      const payload = {
        _app: 'TMS Proje Yük Listesi', _version: 1,
        _exported_at: new Date().toISOString(), data,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tms-yuk-listesi-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast.show('Yedek indirildi.');
    } catch (e) { toast.show(friendlyError(e, 'Yedek alınamadı'), 'er'); }
    finally { setBusy(false); }
  }

  async function onRestoreFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      if (!json?.data) throw new Error('Dosya tanınmadı.');
      const counts = TABLES.map(([t, l]) => `${l}: ${json.data[t]?.length || 0}`).join(' · ');
      setRestore({ json, counts, name: f.name });
    } catch (ex) { toast.show('Yedek dosyası okunamadı: ' + ex.message, 'er'); }
  }

  async function doRestore() {
    const json = restore.json; setRestore(null);
    setBusy(true);
    try {
      // Bağımlılık sırası: önce üst tablolar
      for (const [t] of TABLES) {
        const rows = json.data[t];
        if (!rows?.length) continue;
        const { error } = await supabase.from(t).upsert(rows, { onConflict: 'id' });
        if (error) throw error;
      }
      toast.show('Yedek geri yüklendi.');
      check();
    } catch (e) { toast.show(friendlyError(e, 'Geri yüklenemedi'), 'er'); }
    finally { setBusy(false); }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '(varsayılan proje)';

  return (
    <YukShell title="Ayarlar" subtitle="Kurulum, veri yedeği ve varsayılanlar">
      <Alert kind="er">{err}</Alert>

      <div className="yk-card">
        <div className="yk-card-h">
          Veritabanı durumu
          <span className="grow" />
          <button className="yk-btn gh sm" disabled={busy} onClick={check}>{busy ? <Spinner /> : 'Yeniden denetle'}</button>
        </div>
        {!checks ? <Spinner /> : (
          <>
            <div className="yk-tw" style={{ marginBottom: 12 }}>
              <table className="yk-t">
                <thead><tr><th>Tablo</th><th>Açıklama</th><th className="ctr">Durum</th><th className="num">Kayıt</th></tr></thead>
                <tbody>
                  {TABLES.map(([t, l]) => (
                    <tr key={t}>
                      <td className="yk-mono">{t}</td>
                      <td>{l}</td>
                      <td className="ctr">
                        {checks[t]?.ok
                          ? <span className="yk-b ok">Hazır</span>
                          : <span className="yk-b dg">Yok</span>}
                      </td>
                      <td className="num">{checks[t]?.ok ? checks[t].count : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {allOk ? (
              <div className="yk-alert ok">Tüm tablolar hazır. Uygulamayı kullanmaya başlayabilirsiniz.</div>
            ) : (
              <div className="yk-alert wn">
                <b>Kurulum gerekiyor.</b> Supabase panelinde <b>SQL Editor → New query</b> açın,
                depodaki <span className="yk-mono">update-v7.sql</span> dosyasının tamamını yapıştırıp
                <b> Run</b> deyin. Fotoğraf yükleyebilmek için ayrıca <b>Storage</b> bölümünde
                <span className="yk-mono"> photos</span> adında <b>public</b> bir bucket bulunmalı
                (rapor uygulaması için zaten oluşturulduysa yeterlidir).
              </div>
            )}
            <div className="yk-hint">Bağlı proje: <span className="yk-mono">{url}</span></div>
          </>
        )}
      </div>

      <div className="yk-card">
        <div className="yk-card-h">Varsayılan Excel şablonu</div>
        {!templates.length ? (
          <div className="yk-hint">
            Kayıtlı şablon yok — çıktılar uygulamayla gelen <b>TMS Standart Yük Listesi</b> biçiminde
            üretilir. <a className="yk-link" href="/yuk/sablonlar">Şablon ekleyin →</a>
          </div>
        ) : (
          <Field label="Yeni projeler bu şablonla açılır">
            <select className="yk-sel" value={templates.find((t) => t.is_default)?.id || ''}
              onChange={async (e) => {
                try { const t = templates.find((x) => x.id === e.target.value); await setDefaultTemplate(e.target.value, t?.kind || 'yuk'); setTemplates(await listTemplates()); toast.show('Varsayılan güncellendi.'); }
                catch (ex) { toast.show(friendlyError(ex), 'er'); }
              }}>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        )}
      </div>

      <div className="yk-card">
        <div className="yk-card-h">Veri yedeği</div>
        <div className="yk-hint" style={{ marginBottom: 12 }}>
          Cihaz kütüphanesi, mahaller, şablonlar ve tüm projeler tek bir JSON dosyasına yazılır.
          Geri yüklerken aynı <span className="yk-mono">id</span>’ye sahip kayıtların üzerine yazılır,
          eksik olanlar eklenir.
        </div>
        <div className="yk-row">
          <button className="yk-btn gh" disabled={busy} onClick={backup}>⬇ Yedek al (JSON)</button>
          <label className="yk-btn gh" style={{ cursor: 'pointer' }}>
            ⬆ Yedekten geri yükle
            <input type="file" accept="application/json,.json" onChange={onRestoreFile} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      <div className="yk-card">
        <div className="yk-card-h">Veriler nasıl korunuyor?</div>
        <div className="yk-hint" style={{ lineHeight: 1.7 }}>
          <p style={{ marginBottom: 8 }}>
            <b>Cihaz kütüphanesi</b> merkezîdir: bir cihazı bir kez tanımlar, tüm projelerde
            tekrar tekrar kullanırsınız.
          </p>
          <p style={{ marginBottom: 8 }}>
            <b>Projeler kütüphaneden bağımsızdır.</b> Bir cihazı projeye eklediğiniz anda, o cihazın
            tüm bilgileri (marka, model, fotoğraf, ölçüler, yük değerleri, teknik bilgiler) satıra
            kopyalanır. Kütüphanedeki cihazı sonradan değiştirseniz — hatta silseniz — eski
            projeleriniz aynen kalır, Excel çıktıları değişmez.
          </p>
          <p style={{ marginBottom: 8 }}>
            Bir projeyi bilerek güncel bilgilere taşımak isterseniz, proje sayfasında ilgili satırdaki
            <b> ⟳ Kütüphaneden tazele</b> düğmesini kullanın. Değişen alanlar önce eski/yeni
            karşılaştırmasıyla gösterilir.
          </p>
          <p>
            <b>Fotoğraflar</b> silinmez: bir cihazın fotoğrafını değiştirdiğinizde eski görsel
            depoda kalır, böylece o fotoğrafı kullanan eski projelerin Excel çıktıları bozulmaz.
          </p>
        </div>
      </div>

      <Confirm open={!!restore} title="Yedek geri yüklensin mi?"
        confirmText="Geri yükle"
        body={<>
          <b>{restore?.name}</b> içeriği veritabanına yazılacak.<br />
          İçerik: {restore?.counts}<br /><br />
          Aynı kimliğe sahip kayıtların üzerine yazılır. Devam etmeden önce mevcut verinin
          yedeğini almanız önerilir.
        </>}
        onCancel={() => setRestore(null)} onConfirm={doRestore} />
      {toast.node}
    </YukShell>
  );
}
