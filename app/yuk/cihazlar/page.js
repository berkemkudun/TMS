'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import YukShell from '../YukShell';
import DeviceForm from './DeviceForm';
import { Modal, Alert, Spinner, Empty, Confirm, useToast, useDebounced, tr, wattText } from '../ui';
import {
  listDevices, createDevice, updateDevice, deleteDevice, archiveDevice, friendlyError,
} from '../../../lib/yuk/store';
import {
  emptyDevice, devicePowerW, deviceCurrentA, dimensionsText, phaseLabel, isPassive, money,
} from '../../../lib/yuk/model';
import { ROLES } from '../../../lib/yuk/excelSpec';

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
  const [imp, setImp] = useState(null);       // { rows, spec, currency, file, picked }
  const [impBusy, setImpBusy] = useState(false);
  const impFile = useRef(null);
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

  /** Excel dosyasını sunucuda çözümleyip ürün adaylarını getirir. */
  async function onImportFile(e, override) {
    const f = e?.target?.files?.[0] || imp?.file;
    if (e?.target) e.target.value = '';
    if (!f) return;
    setImpBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      if (override) fd.append('override', JSON.stringify(override));
      const res = await fetch('/api/yuk/import-devices', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Dosya okunamadı');

      const existing = new Set(devices.map(
        (d) => `${(d.brand || '').toLocaleUpperCase('tr')}|${(d.model || '').toLocaleUpperCase('tr')}`
      ));
      const rows = j.rows.map((r, i) => ({
        ...r, _i: i,
        _exists: existing.has(`${(r.brand || '').toLocaleUpperCase('tr')}|${(r.model || '').toLocaleUpperCase('tr')}`),
      }));
      setImp({
        ...j, file: f, rows,
        picked: new Set(rows.filter((r) => !r._exists).map((r) => r._i)),
      });
    } catch (ex) {
      toast.show(ex.message, 'er');
    } finally { setImpBusy(false); }
  }

  /** Seçilen ürünleri kütüphaneye ekler. */
  async function runImport() {
    const chosen = imp.rows.filter((r) => imp.picked.has(r._i));
    if (!chosen.length) return;
    setImpBusy(true);
    let added = 0;
    try {
      for (const r of chosen) {
        await createDevice({
          ...emptyDevice(),
          brand: r.brand || '', model: r.model || '', name: r.name || '',
          category: r.category || '',
          dimensions_text: r.dimensions_text || '',
          supply_text: r.supply_text || '', load_text: r.load_text || '',
          list_price: r.list_price ?? null,
          currency: imp.currency || 'EUR',
          power_w: r.power_w ?? null, current_a: r.current_a ?? null,
          phase: r.supply_text || r.load_text ? '1F' : '1F',
        });
        added++;
      }
      setImp(null);
      toast.show(`${added} ürün kütüphaneye eklendi.`);
      load();
    } catch (e) {
      toast.show(friendlyError(e, `İçe aktarma ${added}. üründe durdu`), 'er');
      load();
    } finally { setImpBusy(false); }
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
        <input ref={impFile} type="file" accept=".xlsx,.xlsm" style={{ display: 'none' }}
          onChange={(e) => onImportFile(e)} />
        <button className="yk-btn gh" disabled={impBusy} onClick={() => impFile.current?.click()}>
          {impBusy ? <><Spinner /> Okunuyor…</> : '⬆ Excel’den içe aktar'}
        </button>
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

      {/* Excel'den ürün içe aktarma */}
      <Modal open={!!imp} wide title="Excel’den ürün içe aktar" onClose={() => setImp(null)}
        footer={<>
          <span className="yk-hint" style={{ marginRight: 'auto' }}>
            {imp ? `${imp.picked.size} / ${imp.rows.length} ürün seçili` : ''}
          </span>
          <button className="yk-btn gh" onClick={() => setImp(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!imp?.picked.size || impBusy} onClick={runImport}>
            {impBusy ? <><Spinner /> Ekleniyor…</> : 'Seçilenleri ekle'}
          </button>
        </>}>
        {imp && (
          <>
            <div className="yk-alert">
              <b>{imp.file?.name}</b> · sayfa <b>{imp.spec.sheetName}</b> ·
              başlık {imp.spec.headerRow}. satırda · para birimi <b>{imp.currency}</b>.
              Zaten kütüphanede olan ürünlerin işareti kaldırıldı.
            </div>

            <div className="yk-lbl">Sütun eşlemesi</div>
            <div className="yk-hint" style={{ marginBottom: 8 }}>
              Yanlış eşleşen bir sütun varsa değiştirin; liste yeniden okunur.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {imp.spec.columns.map((c) => (
                <div key={c.index} style={{ minWidth: 170 }}>
                  <div className="yk-hint" style={{ marginBottom: 3 }}>
                    {String.fromCharCode(65 + (c.index % 26))} · {c.header || '(boş)'}
                  </div>
                  <select className="yk-sel" style={{ padding: '5px 8px' }} value={c.role}
                    onChange={(e) => {
                      const override = {};
                      for (const x of imp.spec.columns) {
                        if (x.role !== 'none') override[x.role] = x.index;
                      }
                      // eski rolü bırak, yenisini bu sütuna ata
                      if (c.role !== 'none') delete override[c.role];
                      if (e.target.value !== 'none') override[e.target.value] = c.index;
                      onImportFile(null, override);
                    }}>
                    {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
              ))}
            </div>

            {!imp.rows.length ? (
              <Empty icon="🔍" title="Ürün bulunamadı">
                Sütun eşlemesini kontrol edin — en azından <b>Marka</b> veya <b>Model</b> sütunu seçili olmalı.
              </Empty>
            ) : (
              <div className="yk-tw" style={{ maxHeight: '46vh', overflowY: 'auto' }}>
                <table className="yk-t">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>
                        <input type="checkbox"
                          checked={imp.picked.size === imp.rows.length && imp.rows.length > 0}
                          onChange={(e) => setImp((s) => ({
                            ...s,
                            picked: e.target.checked ? new Set(s.rows.map((r) => r._i)) : new Set(),
                          }))} />
                      </th>
                      <th>Marka</th><th>Model</th><th>Açıklama</th><th>Tip</th>
                      <th className="num">Fiyat</th><th style={{ width: 90 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {imp.rows.map((r) => (
                      <tr key={r._i} style={r._exists ? { opacity: .55 } : undefined}>
                        <td>
                          <input type="checkbox" checked={imp.picked.has(r._i)}
                            onChange={(e) => setImp((s) => {
                              const p = new Set(s.picked);
                              if (e.target.checked) p.add(r._i); else p.delete(r._i);
                              return { ...s, picked: p };
                            })} />
                        </td>
                        <td style={{ fontWeight: 600 }}>{r.brand || '—'}</td>
                        <td style={{ fontWeight: 600 }}>{r.model || '—'}</td>
                        <td style={{ maxWidth: 320, color: 'var(--yk-muted)' }}>{r.name}</td>
                        <td>{r.category && <span className="yk-b mu">{r.category}</span>}</td>
                        <td className="num">{r.list_price === null ? '—' : money(r.list_price, imp.currency)}</td>
                        <td>{r._exists && <span className="yk-b wn">kütüphanede</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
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
