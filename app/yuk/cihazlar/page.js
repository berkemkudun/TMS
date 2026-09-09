'use client';
import { useEffect, useMemo, useState } from 'react';
import YukShell from '../YukShell';
import DeviceForm from './DeviceForm';
import { Modal, Alert, Spinner, Empty, Confirm, useToast, useDebounced, tr, wattText } from '../ui';
import {
  listDevices, createDevice, updateDevice, deleteDevice, archiveDevice, friendlyError,
} from '../../../lib/yuk/store';
import {
  emptyDevice, devicePowerW, deviceCurrentA, dimensionsText, phaseLabel, isPassive,
} from '../../../lib/yuk/model';

export default function DevicesPage() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const [cat, setCat] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [view, setView] = useState('table');

  const [editing, setEditing] = useState(null);   // {mode:'new'|'edit', device}
  const [draft, setDraft] = useState(null);
  const [valid, setValid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const toast = useToast();
  const qd = useDebounced(q);

  async function load() {
    setLoading(true); setErr('');
    try { setDevices(await listDevices(showArchived)); }
    catch (e) { setErr(friendlyError(e, 'Cihazlar yüklenemedi')); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [showArchived]); // eslint-disable-line

  useEffect(() => {
    const v = localStorage.getItem('yk_dev_view');
    if (v) setView(v);
  }, []);
  const setViewP = (v) => { setView(v); localStorage.setItem('yk_dev_view', v); };

  const brands = useMemo(
    () => [...new Set(devices.map((d) => d.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [devices]
  );
  const cats = useMemo(
    () => [...new Set(devices.map((d) => d.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [devices]
  );

  const filtered = useMemo(() => {
    const s = qd.trim().toLocaleLowerCase('tr');
    return devices.filter((d) => {
      if (brand && d.brand !== brand) return false;
      if (cat && d.category !== cat) return false;
      if (!s) return true;
      return [d.brand, d.model, d.name, d.category, d.notes]
        .filter(Boolean).join(' ').toLocaleLowerCase('tr').includes(s);
    });
  }, [devices, qd, brand, cat]);

  function openNew() { setDraft({ ...emptyDevice() }); setEditing({ mode: 'new' }); setValid(false); }
  function openEdit(d) { setDraft({ ...d }); setEditing({ mode: 'edit', device: d }); setValid(true); }

  async function save() {
    setSaving(true);
    try {
      if (editing.mode === 'new') {
        await createDevice(draft);
        toast.show('Cihaz kütüphaneye eklendi.');
      } else {
        await updateDevice(editing.device.id, draft);
        toast.show('Cihaz güncellendi. Mevcut projelerin kayıtları değişmedi.');
      }
      setEditing(null); setDraft(null);
      load();
    } catch (e) {
      toast.show(friendlyError(e, 'Kaydedilemedi'), 'er');
    } finally { setSaving(false); }
  }

  async function doDelete() {
    const d = confirmDel; setConfirmDel(null);
    try {
      await deleteDevice(d.id);
      toast.show('Cihaz silindi. Projelerdeki kayıtlar korundu.');
      load();
    } catch (e) { toast.show(friendlyError(e, 'Silinemedi'), 'er'); }
  }

  async function toggleArchive(d) {
    try { await archiveDevice(d.id, !d.archived); load(); }
    catch (e) { toast.show(friendlyError(e), 'er'); }
  }

  return (
    <YukShell
      title="Cihaz Kütüphanesi"
      subtitle={`${devices.length} cihaz${filtered.length !== devices.length ? ` · ${filtered.length} eşleşme` : ''}`}
      actions={<>
        <div className="yk-tabs" style={{ border: 'none', margin: 0 }}>
          <button className={view === 'table' ? 'on' : ''} onClick={() => setViewP('table')}>Tablo</button>
          <button className={view === 'card' ? 'on' : ''} onClick={() => setViewP('card')}>Kart</button>
        </div>
        <button className="yk-btn" onClick={openNew}>+ Yeni cihaz</button>
      </>}
    >
      <Alert kind="er">{err}</Alert>

      <div className="yk-card" style={{ marginBottom: 14 }}>
        <div className="yk-row">
          <input className="yk-in" style={{ flex: '2 1 260px' }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Ara: marka, model, cihaz adı…" />
          <select className="yk-sel" style={{ flex: '1 1 150px' }} value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">Tüm markalar</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select className="yk-sel" style={{ flex: '1 1 150px' }} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Tüm tipler</option>
            {cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="yk-hint" style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', paddingBottom: 9 }}>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Arşivdekiler
          </label>
          {(q || brand || cat) && (
            <button className="yk-btn gh" onClick={() => { setQ(''); setBrand(''); setCat(''); }}>Temizle</button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="yk-empty"><Spinner /> <div style={{ marginTop: 10 }}>Yükleniyor…</div></div>
      ) : !filtered.length ? (
        <div className="yk-card">
          <Empty
            icon="🔌"
            title={devices.length ? 'Eşleşen cihaz yok' : 'Kütüphane henüz boş'}
            action={<button className="yk-btn" onClick={openNew}>+ İlk cihazı ekle</button>}
          >
            {devices.length
              ? 'Filtreleri temizleyip yeniden deneyin.'
              : 'Projelerde kullandığınız cihazları bir kez tanımlayın; sonra her projede tekrar tekrar seçin.'}
          </Empty>
        </div>
      ) : view === 'card' ? (
        <div className="yk-grid yk-g3">
          {filtered.map((d) => (
            <div key={d.id} className="yk-dev" onClick={() => openEdit(d)}>
              {d.photo_url
                ? <img className="yk-dev-img" src={d.photo_url} alt="" loading="lazy" />
                : <div className="yk-dev-img ph">📷</div>}
              <div className="yk-dev-b">
                <div className="br">{d.brand || '—'}</div>
                <div className="md">{d.model || '—'}</div>
                <div className="nm">{d.name}</div>
                <div className="mt">
                  {d.category && <span className="yk-b mu">{d.category}</span>}
                  {d.archived && <span className="yk-b wn">Arşiv</span>}
                  {isPassive(d)
                    ? <span className="yk-b mu">Pasif</span>
                    : <span className="yk-b">{wattText(devicePowerW(d))}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="yk-tw">
          <table className="yk-t">
            <thead>
              <tr>
                <th style={{ width: 62 }}>Foto</th>
                <th>Marka</th><th>Model</th><th>Cihaz</th><th>Tip</th>
                <th className="num">Güç</th><th className="num">Akım</th>
                <th>Besleme</th><th>Ölçüler</th><th style={{ width: 200 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => (
                <tr key={d.id} style={{ cursor: 'pointer' }} onClick={() => openEdit(d)}>
                  <td>{d.photo_url
                    ? <img className="yk-thumb" src={d.photo_url} alt="" loading="lazy" />
                    : <div className="yk-thumb ph">📷</div>}</td>
                  <td style={{ fontWeight: 600 }}>{d.brand}{d.archived && <span className="yk-b wn" style={{ marginLeft: 6 }}>Arşiv</span>}</td>
                  <td style={{ fontWeight: 600 }}>{d.model}</td>
                  <td style={{ maxWidth: 300, color: 'var(--yk-muted)' }}>{d.name}</td>
                  <td>{d.category && <span className="yk-b mu">{d.category}</span>}</td>
                  <td className="num">{isPassive(d) ? '—' : wattText(devicePowerW(d))}</td>
                  <td className="num">{isPassive(d) ? '—' : (deviceCurrentA(d) === null ? '—' : tr(deviceCurrentA(d), 2) + ' A')}</td>
                  <td style={{ fontSize: 12, color: 'var(--yk-muted)' }}>{phaseLabel(d.phase)}</td>
                  <td style={{ fontSize: 12, color: 'var(--yk-muted)', maxWidth: 230, whiteSpace: 'pre-wrap' }}>
                    {(dimensionsText(d) || '—').split('\n')[0]}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                    <button className="yk-btn gh sm" onClick={() => openEdit(d)}>Düzenle</button>{' '}
                    <button className="yk-btn gh sm" onClick={() => toggleArchive(d)} title={d.archived ? 'Arşivden çıkar' : 'Arşivle'}>
                      {d.archived ? '↩' : '🗄'}
                    </button>{' '}
                    <button className="yk-btn dg sm" onClick={() => setConfirmDel(d)}>Sil</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!editing} wide
        title={editing?.mode === 'new' ? 'Yeni cihaz' : `Cihazı düzenle — ${editing?.device?.brand || ''} ${editing?.device?.model || ''}`}
        onClose={() => { setEditing(null); setDraft(null); }}
        footer={<>
          <button className="yk-btn gh" onClick={() => { setEditing(null); setDraft(null); }}>Vazgeç</button>
          <button className="yk-btn" disabled={!valid || saving} onClick={save}>
            {saving ? <><Spinner /> Kaydediliyor…</> : 'Kaydet'}
          </button>
        </>}
      >
        {editing?.mode === 'edit' && (
          <div className="yk-alert">
            ℹ️ Buradaki değişiklikler <b>mevcut projeleri etkilemez</b>. Her proje, cihazın
            eklendiği andaki bilgilerini kendi içinde saklar. Bir projeyi bilerek güncellemek
            isterseniz proje sayfasındaki <b>“Kütüphaneden tazele”</b> düğmesini kullanın.
          </div>
        )}
        {draft && (
          <DeviceForm value={draft} brands={brands} categories={cats}
            onChange={setDraft} onValidChange={setValid} />
        )}
      </Modal>

      <Confirm
        open={!!confirmDel} danger
        title="Cihaz silinsin mi?"
        body={<>
          <b>{confirmDel?.brand} {confirmDel?.model}</b> kütüphaneden kalıcı olarak silinecek.
          Bu cihazın kullanıldığı projelerin satırları <b>silinmez</b> — kayıtlı bilgileriyle
          yerinde kalır. Cihazı ileride tekrar kullanmayacaksanız silmek yerine
          <b> arşivlemeyi</b> tercih edebilirsiniz.
        </>}
        onCancel={() => setConfirmDel(null)} onConfirm={doDelete}
      />
      {toast.node}
    </YukShell>
  );
}
