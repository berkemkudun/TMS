'use client';
import { useMemo, useState } from 'react';
import { Modal, Field, Spinner, Empty, useDebounced, wattText } from '../../ui';
import { devicePowerW, isPassive } from '../../../../lib/yuk/model';

/**
 * Kütüphaneden cihaz seçip mahale atama penceresi.
 * Aynı anda birden çok cihaz seçilip adetleriyle eklenebilir.
 */
export default function DevicePicker({ open, devices, rooms, defaultRoomId, onClose, onAdd, busy }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [roomId, setRoomId] = useState(defaultRoomId || rooms[0]?.id || '');
  const [picked, setPicked] = useState({});   // deviceId -> qty
  const qd = useDebounced(q);

  const cats = useMemo(
    () => [...new Set(devices.map((d) => d.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [devices]
  );

  const list = useMemo(() => {
    const s = qd.trim().toLocaleLowerCase('tr');
    return devices.filter((d) => {
      if (cat && d.category !== cat) return false;
      if (!s) return true;
      return [d.brand, d.model, d.name, d.category].filter(Boolean)
        .join(' ').toLocaleLowerCase('tr').includes(s);
    });
  }, [devices, qd, cat]);

  const total = Object.values(picked).reduce((a, b) => a + (Number(b) || 0), 0);
  const count = Object.keys(picked).length;

  const toggle = (id) => setPicked((s) => {
    const n = { ...s };
    if (n[id]) delete n[id]; else n[id] = 1;
    return n;
  });
  const setQty = (id, v) => setPicked((s) => ({ ...s, [id]: v }));

  function submit() {
    const entries = Object.entries(picked)
      .map(([id, qty]) => ({ device: devices.find((d) => d.id === id), qty: Math.max(1, Number(qty) || 1) }))
      .filter((e) => e.device);
    onAdd(roomId, entries);
    setPicked({}); setQ('');
  }

  return (
    <Modal open={open} wide title="Kütüphaneden cihaz ekle" onClose={onClose}
      footer={<>
        <span className="yk-hint" style={{ marginRight: 'auto' }}>
          {count ? `${count} cihaz · toplam ${total} adet` : 'Cihaz seçilmedi'}
        </span>
        <button className="yk-btn gh" onClick={onClose}>Kapat</button>
        <button className="yk-btn" disabled={!count || !roomId || busy} onClick={submit}>
          {busy ? <><Spinner /> Ekleniyor…</> : 'Mahale ekle'}
        </button>
      </>}>
      <div className="yk-row" style={{ marginBottom: 12 }}>
        <Field label="Hangi mahale?" style={{ flex: '1 1 240px', marginBottom: 0 }}>
          <select className="yk-sel" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            {!rooms.length && <option value="">Önce mahal ekleyin</option>}
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="Ara" style={{ flex: '2 1 240px', marginBottom: 0 }}>
          <input className="yk-in" autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Marka, model, cihaz adı…" />
        </Field>
        <Field label="Tip" style={{ flex: '1 1 150px', marginBottom: 0 }}>
          <select className="yk-sel" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Tümü</option>
            {cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      </div>

      {!devices.length ? (
        <Empty icon="🔌" title="Kütüphane boş"
          action={<a className="yk-btn" href="/yuk/cihazlar">Cihaz kütüphanesine git</a>}>
          Önce cihaz kütüphanesine cihaz ekleyin.
        </Empty>
      ) : !list.length ? (
        <Empty icon="🔍" title="Eşleşen cihaz yok">Arama kelimesini değiştirin.</Empty>
      ) : (
        <div className="yk-grid yk-g2" style={{ maxHeight: '52vh', overflowY: 'auto', paddingRight: 4 }}>
          {list.map((d) => {
            const on = picked[d.id] !== undefined;
            return (
              <div key={d.id} className="yk-dev pick"
                style={on ? { borderColor: 'var(--yk-accent)', background: 'var(--yk-accent-soft)' } : undefined}
                onClick={() => toggle(d.id)}>
                {d.photo_url
                  ? <img className="yk-dev-img" src={d.photo_url} alt="" loading="lazy" />
                  : <div className="yk-dev-img ph">📷</div>}
                <div className="yk-dev-b">
                  <div className="br">{d.brand}</div>
                  <div className="md">{d.model}</div>
                  <div className="nm">{d.name}</div>
                  <div className="mt">
                    {d.category && <span className="yk-b mu">{d.category}</span>}
                    {!isPassive(d) && <span className="yk-b">{wattText(devicePowerW(d))}</span>}
                  </div>
                  {on && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8 }}
                      onClick={(e) => e.stopPropagation()}>
                      <span className="yk-lbl" style={{ margin: 0 }}>Adet</span>
                      <button className="yk-btn gh sm" onClick={() => setQty(d.id, Math.max(1, (Number(picked[d.id]) || 1) - 1))}>−</button>
                      <input className="yk-in" style={{ width: 66, padding: '4px 8px', textAlign: 'center' }}
                        inputMode="numeric" value={picked[d.id]}
                        onChange={(e) => setQty(d.id, e.target.value.replace(/[^\d]/g, ''))} />
                      <button className="yk-btn gh sm" onClick={() => setQty(d.id, (Number(picked[d.id]) || 1) + 1)}>+</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
