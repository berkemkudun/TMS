'use client';
import { useEffect, useMemo, useState } from 'react';
import YukShell from '../YukShell';
import { Modal, Field, Alert, Spinner, Empty, Confirm, useToast } from '../ui';
import {
  listLocations, createLocation, updateLocation, deleteLocation, friendlyError,
} from '../../../lib/yuk/store';

/** Yat / villa projelerinde en sık kullanılan mahaller. */
const PRESETS = [
  { c: 'İç Mahal', names: ['MAIN SALOON', 'MASTER CABIN', 'VIP CABIN', 'GUEST CABIN 1', 'GUEST CABIN 2',
      'GUEST CABIN 3', 'GUEST CABIN 4', 'UPPER LOUNGE', 'SKY LOUNGE', 'DINING AREA', 'GALLEY',
      'MASTER BATH', 'DRESSING ROOM', 'OWNER OFFICE', 'CINEMA / TV ROOM', 'GYM', 'SPA'] },
  { c: 'Dış Mahal', names: ['FLY BRIDGE', 'SUN DECK', 'MAIN DECK EXTERIOR AFT', 'UPPERDECK EXTERIOR AFT',
      'FOREDECK', 'AFT DECK', 'SWIM PLATFORM', 'BEACH CLUB', 'TERAS', 'BAHÇE', 'HAVUZ'] },
  { c: 'Teknik Hacim', names: ['WHEELHOUSE', 'CREW MESS', 'CREW CABIN', 'ENGINE ROOM', 'LAZARETTE',
      'TECHNICAL ROOM', 'RACK CABIN', 'MAIN CONTROL UNITS', 'IP NETWORK SYSTEM', 'PANO ODASI'] },
];

export default function LocationsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const [presetOpen, setPresetOpen] = useState(false);
  const [picked, setPicked] = useState([]);
  const toast = useToast();

  async function load() {
    setLoading(true); setErr('');
    try { setRows(await listLocations()); }
    catch (e) { setErr(friendlyError(e, 'Mahaller yüklenemedi')); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const grouped = useMemo(() => {
    const m = new Map();
    for (const r of rows) {
      const k = r.category || 'Diğer';
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return [...m.entries()];
  }, [rows]);

  async function save() {
    if (!edit?.name?.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: edit.name.trim(), code: edit.code?.trim() || '',
        category: edit.category?.trim() || '', sort_order: Number(edit.sort_order) || 0,
      };
      if (edit.id) await updateLocation(edit.id, payload);
      else await createLocation(payload);
      setEdit(null); load();
      toast.show('Kaydedildi.');
    } catch (e) { toast.show(friendlyError(e, 'Kaydedilemedi'), 'er'); }
    finally { setSaving(false); }
  }

  async function addPresets() {
    const existing = new Set(rows.map((r) => r.name.toLocaleUpperCase('tr')));
    const toAdd = picked
      .filter((p) => !existing.has(p.name.toLocaleUpperCase('tr')))
      .map((p, i) => ({ name: p.name, category: p.c, code: '', sort_order: rows.length + i }));
    if (!toAdd.length) { setPresetOpen(false); return; }
    try {
      for (const t of toAdd) await createLocation(t);
      toast.show(`${toAdd.length} mahal eklendi.`);
      setPresetOpen(false); setPicked([]); load();
    } catch (e) { toast.show(friendlyError(e, 'Eklenemedi'), 'er'); }
  }

  const togglePick = (c, name) => setPicked((s) =>
    s.some((x) => x.name === name) ? s.filter((x) => x.name !== name) : [...s, { c, name }]);

  return (
    <YukShell
      title="Mahaller"
      subtitle={`${rows.length} kayıtlı mahal · projelere hızlı eklemek için kullanılır`}
      actions={<>
        <button className="yk-btn gh" onClick={() => setPresetOpen(true)}>Hazır listeden ekle</button>
        <button className="yk-btn" onClick={() => setEdit({ name: '', code: '', category: '', sort_order: rows.length })}>
          + Yeni mahal
        </button>
      </>}
    >
      <Alert kind="er">{err}</Alert>

      <div className="yk-alert">
        Buradaki mahaller bir <b>kütüphanedir</b>. Proje açarken bu listeden seçerek mahalleri
        tek tıkla eklersiniz; proje içinde yaptığınız değişiklikler bu listeyi etkilemez.
      </div>

      {loading ? (
        <div className="yk-empty"><Spinner /></div>
      ) : !rows.length ? (
        <div className="yk-card">
          <Empty icon="🚪" title="Henüz mahal yok"
            action={<button className="yk-btn" onClick={() => setPresetOpen(true)}>Hazır listeden ekle</button>}>
            Yat ve villa projelerinde sık kullanılan mahalleri hazır listeden tek seferde ekleyebilirsiniz.
          </Empty>
        </div>
      ) : (
        <div className="yk-grid yk-g2">
          {grouped.map(([cat, list]) => (
            <div className="yk-card" key={cat}>
              <div className="yk-card-h">{cat}<span className="grow" /><span className="yk-b mu">{list.length}</span></div>
              <div className="yk-tw" style={{ border: 'none' }}>
                <table className="yk-t">
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td style={{ color: 'var(--yk-muted)', width: 90 }}>{r.code}</td>
                        <td style={{ width: 120, textAlign: 'right' }}>
                          <button className="yk-btn gh sm" onClick={() => setEdit(r)}>Düzenle</button>{' '}
                          <button className="yk-btn dg sm" onClick={() => setDel(r)}>Sil</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!edit} title={edit?.id ? 'Mahali düzenle' : 'Yeni mahal'} onClose={() => setEdit(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setEdit(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!edit?.name?.trim() || saving} onClick={save}>
            {saving ? <Spinner /> : 'Kaydet'}
          </button>
        </>}>
        <Field label="Mahal adı *" hint="Excel’in LOCATION sütununa bu ad yazılır.">
          <input className="yk-in" autoFocus value={edit?.name || ''}
            onChange={(e) => setEdit((s) => ({ ...s, name: e.target.value }))} placeholder="MASTER CABIN" />
        </Field>
        <div className="yk-row">
          <Field label="Kod" style={{ flex: 1 }}>
            <input className="yk-in" value={edit?.code || ''}
              onChange={(e) => setEdit((s) => ({ ...s, code: e.target.value }))} placeholder="MC" />
          </Field>
          <Field label="Grup" style={{ flex: 1 }}>
            <input className="yk-in" list="yk-loc-cats" value={edit?.category || ''}
              onChange={(e) => setEdit((s) => ({ ...s, category: e.target.value }))} placeholder="İç Mahal" />
            <datalist id="yk-loc-cats">{PRESETS.map((p) => <option key={p.c} value={p.c} />)}</datalist>
          </Field>
          <Field label="Sıra" style={{ flex: '0 0 90px' }}>
            <input className="yk-in" inputMode="numeric" value={edit?.sort_order ?? 0}
              onChange={(e) => setEdit((s) => ({ ...s, sort_order: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Modal open={presetOpen} wide title="Hazır mahal listesi" onClose={() => setPresetOpen(false)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setPresetOpen(false)}>Vazgeç</button>
          <button className="yk-btn" disabled={!picked.length} onClick={addPresets}>
            {picked.length ? `${picked.length} mahali ekle` : 'Mahal seçin'}
          </button>
        </>}>
        <div className="yk-hint" style={{ marginBottom: 12 }}>
          Zaten kayıtlı olan adlar tekrar eklenmez.
        </div>
        {PRESETS.map((g) => (
          <div key={g.c} style={{ marginBottom: 16 }}>
            <div className="yk-lbl">{g.c}</div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {g.names.map((n) => {
                const on = picked.some((x) => x.name === n);
                const exists = rows.some((r) => r.name.toLocaleUpperCase('tr') === n.toLocaleUpperCase('tr'));
                return (
                  <button key={n} disabled={exists}
                    className={'yk-btn sm ' + (on ? '' : 'gh')}
                    style={exists ? { opacity: .4 } : undefined}
                    onClick={() => togglePick(g.c, n)}>
                    {exists ? '✓ ' : on ? '● ' : ''}{n}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </Modal>

      <Confirm open={!!del} danger title="Mahal silinsin mi?"
        body={<><b>{del?.name}</b> mahal kütüphanesinden silinecek. Projelerde kullanılan mahaller etkilenmez.</>}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          try { await deleteLocation(del.id); setDel(null); load(); toast.show('Silindi.'); }
          catch (e) { toast.show(friendlyError(e), 'er'); }
        }} />
      {toast.node}
    </YukShell>
  );
}
