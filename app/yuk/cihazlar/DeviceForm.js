'use client';
import { useEffect, useRef, useState } from 'react';
import { Field, Alert, Spinner } from '../ui';
import {
  PHASES, DEFAULT_CATEGORIES, CURRENCIES, emptyDevice, devicePowerW, deviceCurrentA,
  dimensionsText, supplyText, loadText, money, num,
} from '../../../lib/yuk/model';
import { uploadDevicePhoto, friendlyError } from '../../../lib/yuk/store';

/** Cihaz ekleme / düzenleme formu. */
export default function DeviceForm({ value, brands = [], categories = [], onChange, onValidChange }) {
  const [d, setD] = useState(() => ({ ...emptyDevice(), ...(value || {}) }));
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);

  useEffect(() => { onChange?.(d); onValidChange?.(!!(d.brand?.trim() || d.model?.trim() || d.name?.trim())); }, [d]); // eslint-disable-line

  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setV = (k, v) => setD((s) => ({ ...s, [k]: v }));

  async function onPhoto(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { setErr('Fotoğraf 8 MB’den küçük olmalı.'); return; }
    setUploading(true); setErr('');
    try {
      setV('photo_url', await uploadDevicePhoto(f));
    } catch (ex) {
      setErr(friendlyError(ex, 'Fotoğraf yüklenemedi'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const specs = Array.isArray(d.specs) ? d.specs : [];
  const setSpec = (i, k, v) => {
    const next = specs.map((s, j) => (j === i ? { ...s, [k]: v } : s));
    setV('specs', next);
  };

  const p = devicePowerW(d);
  const a = deviceCurrentA(d);
  const catList = [...new Set([...DEFAULT_CATEGORIES, ...categories])].filter(Boolean);

  return (
    <div>
      <Alert kind="er">{err}</Alert>

      <div className="yk-grid yk-g2">
        <div>
          <Field label="Marka *">
            <input className="yk-in" list="yk-brands" value={d.brand || ''} onChange={set('brand')} placeholder="BOWERS & WILKINS" />
            <datalist id="yk-brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
          </Field>
          <Field label="Model / ürün kodu *">
            <input className="yk-in" value={d.model || ''} onChange={set('model')} placeholder="CCM382" />
          </Field>
          <Field label="Cihaz adı / açıklaması">
            <textarea className="yk-ta" style={{ minHeight: 62 }} value={d.name || ''} onChange={set('name')}
              placeholder='8" 2-Way in-Ceiling Speaker' />
          </Field>
          <Field label="Cihaz tipi">
            <input className="yk-in" list="yk-cats" value={d.category || ''} onChange={set('category')} placeholder="Speaker" />
            <datalist id="yk-cats">{catList.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
        </div>

        <div>
          <Field label="Fotoğraf">
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              {d.photo_url
                ? <img src={d.photo_url} alt="" className="yk-dev-img" style={{ width: 104, height: 104, flex: '0 0 104px' }} />
                : <div className="yk-dev-img ph" style={{ width: 104, height: 104, flex: '0 0 104px' }}>📷</div>}
              <div style={{ flex: 1 }}>
                <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} id="yk-photo-in" />
                <button className="yk-btn gh sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                  {uploading ? <><Spinner /> Yükleniyor…</> : (d.photo_url ? 'Değiştir' : 'Fotoğraf yükle')}
                </button>
                {d.photo_url && (
                  <button className="yk-btn dg sm" style={{ marginLeft: 6 }} onClick={() => setV('photo_url', null)}>Kaldır</button>
                )}
                <div className="yk-hint" style={{ marginTop: 8 }}>
                  Excel’in fotoğraf sütununa bu görsel gömülür. Beyaz zeminli, kırpılmış ürün görselleri en iyi sonucu verir.
                </div>
              </div>
            </div>
          </Field>

          <div className="yk-row">
            <Field label="En (mm)" style={{ flex: 1 }}>
              <input className="yk-in" inputMode="decimal" value={d.width_mm ?? ''} onChange={set('width_mm')} placeholder="290" />
            </Field>
            <Field label="Boy / derinlik (mm)" style={{ flex: 1 }}>
              <input className="yk-in" inputMode="decimal" value={d.depth_mm ?? ''} onChange={set('depth_mm')} placeholder="85" />
            </Field>
            <Field label="Yükseklik (mm)" style={{ flex: 1 }}>
              <input className="yk-in" inputMode="decimal" value={d.height_mm ?? ''} onChange={set('height_mm')} placeholder="85" />
            </Field>
            <Field label="Ağırlık (kg)" style={{ flex: 1 }}>
              <input className="yk-in" inputMode="decimal" value={d.weight_kg ?? ''} onChange={set('weight_kg')} placeholder="2.7" />
            </Field>
          </div>
        </div>
      </div>

      <Field
        label="Ölçü metni (Excel’e birebir yazılır)"
        hint="Boş bırakılırsa yukarıdaki ölçülerden otomatik üretilir. Çok satırlı yazabilirsiniz."
      >
        <textarea className="yk-ta" value={d.dimensions_text || ''} onChange={set('dimensions_text')}
          placeholder={'Ø290 mm dış çap x 85 mm derinlik\nKesim: Ø249 mm'} />
      </Field>

      <div className="yk-card" style={{ background: 'var(--yk-panel2)', marginBottom: 12 }}>
        <div className="yk-card-h">⚡ Elektriksel yük<span className="grow" /></div>
        <div className="yk-row">
          <Field label="Faz / besleme tipi" style={{ flex: '1 1 190px' }}>
            <select className="yk-sel" value={d.phase || '1F'} onChange={set('phase')}>
              {PHASES.map((p2) => <option key={p2.value} value={p2.value}>{p2.label}</option>)}
            </select>
          </Field>
          <Field label="Gerilim (V)" style={{ flex: '1 1 110px' }}>
            <input className="yk-in" inputMode="decimal" value={d.voltage_v ?? ''} onChange={set('voltage_v')} placeholder="230" />
          </Field>
          <Field label="Akım (A)" style={{ flex: '1 1 110px' }}>
            <input className="yk-in" inputMode="decimal" value={d.current_a ?? ''} onChange={set('current_a')} placeholder="0.91" />
          </Field>
          <Field label="Güç (W)" style={{ flex: '1 1 110px' }}>
            <input className="yk-in" inputMode="decimal" value={d.power_w ?? ''} onChange={set('power_w')} placeholder="210" />
          </Field>
          <Field label="cos φ" style={{ flex: '1 1 90px' }}>
            <input className="yk-in" inputMode="decimal" value={d.power_factor ?? ''} onChange={set('power_factor')} placeholder="1" />
          </Field>
        </div>
        <div className="yk-hint">
          Yalnızca bildiğiniz değerleri girin — eksik olan <b>güç ↔ akım</b> ilişkisinden hesaplanır
          {d.phase === '3F' ? ' (trifazede P = √3·U·I·cosφ)' : ''}.
          {' '}Hesaplanan: <b>{p === null ? '—' : Math.round(p * 100) / 100 + ' W'}</b> ·
          {' '}<b>{a === null ? '—' : Math.round(a * 1000) / 1000 + ' A'}</b>
        </div>
        <div className="yk-row" style={{ marginTop: 10 }}>
          <Field label="Besleme metni (SUPPLY)" style={{ flex: '1 1 260px' }}>
            <textarea className="yk-ta" style={{ minHeight: 56 }} value={d.supply_text || ''} onChange={set('supply_text')}
              placeholder={supplyText({ ...d, supply_text: '' }) || 'AC 230 V, 50/60 Hz'} />
          </Field>
          <Field label="Yük metni (LOAD)" style={{ flex: '1 1 260px' }}>
            <textarea className="yk-ta" style={{ minHeight: 56 }} value={d.load_text || ''} onChange={set('load_text')}
              placeholder={loadText({ ...d, load_text: '' }) || '≈0.91 A @ 230 V (210 W)'} />
          </Field>
        </div>
        <div className="yk-hint">
          Bu iki alan Excel’e yazılan metinlerdir. Boş bırakılırsa yukarıdaki sayısal değerlerden üretilir.
        </div>
      </div>

      <div className="yk-card" style={{ background: 'var(--yk-panel2)', marginBottom: 12 }}>
        <div className="yk-card-h">💶 Fiyat<span className="grow" /></div>
        <div className="yk-row">
          <Field label="Para birimi" style={{ flex: '1 1 130px' }}>
            <select className="yk-sel" value={d.currency || 'EUR'} onChange={set('currency')}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.label}</option>)}
            </select>
          </Field>
          <Field label="Satış fiyatı" style={{ flex: '1 1 130px' }}>
            <input className="yk-in" inputMode="decimal" value={d.list_price ?? ''} onChange={set('list_price')} placeholder="330" />
          </Field>
          <Field label="Maliyet" style={{ flex: '1 1 130px' }}>
            <input className="yk-in" inputMode="decimal" value={d.cost_price ?? ''} onChange={set('cost_price')} placeholder="237.60" />
          </Field>
          <Field label="Tedarikçi iskontosu (%)" style={{ flex: '1 1 150px' }}>
            <input className="yk-in" inputMode="decimal"
              value={d.supplier_discount === null || d.supplier_discount === undefined || d.supplier_discount === ''
                ? '' : Math.round(Number(d.supplier_discount) * 1000) / 10}
              onChange={(e) => {
                const v = e.target.value;
                setV('supplier_discount', v === '' ? null : Number(String(v).replace(',', '.')) / 100);
              }}
              placeholder="28" />
          </Field>
          <Field label="Tedarikçi" style={{ flex: '1 1 160px' }}>
            <input className="yk-in" value={d.supplier || ''} onChange={set('supplier')} placeholder="Distribütör" />
          </Field>
        </div>
        <div className="yk-hint">
          Satış fiyatı teklifin <b>PRICE</b> sütununa yazılır. Maliyet boşsa satış fiyatına
          tedarikçi iskontosu uygulanarak hesaplanır — kârlılık dökümü bu değere göre çıkar.
          {(() => {
            const list = num(d.list_price), cost = num(d.cost_price), disc = num(d.supplier_discount);
            const eff = cost !== null ? cost : (list !== null && disc !== null ? list * (1 - disc) : null);
            if (list === null || eff === null) return null;
            const kar = list - eff;
            return <> {' '}Bu cihazda kâr: <b>{money(kar, d.currency)}</b>
              {list > 0 ? <> (%{(kar / list * 100).toFixed(1)})</> : null}.</>;
          })()}
        </div>
      </div>

      <Field label="Diğer teknik bilgiler">
        {specs.map((s, i) => (
          <div className="yk-row" key={i} style={{ marginBottom: 6, alignItems: 'center', flexWrap: 'nowrap' }}>
            <input className="yk-in" style={{ flex: '0 0 34%' }} value={s.k || ''}
              onChange={(e) => setSpec(i, 'k', e.target.value)} placeholder="Empedans" />
            <input className="yk-in" style={{ flex: 1 }} value={s.v || ''}
              onChange={(e) => setSpec(i, 'v', e.target.value)} placeholder="8 Ω" />
            <button className="yk-btn dg sm" onClick={() => setV('specs', specs.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button className="yk-btn gh sm" onClick={() => setV('specs', [...specs, { k: '', v: '' }])}>+ Satır ekle</button>
      </Field>

      <Field label="Not">
        <textarea className="yk-ta" style={{ minHeight: 56 }} value={d.notes || ''} onChange={set('notes')} />
      </Field>

      <div className="yk-card" style={{ background: 'var(--yk-panel2)' }}>
        <div className="yk-card-h">👁 Excel’de nasıl görünecek</div>
        <div className="yk-grid yk-g3" style={{ gap: 10 }}>
          <div>
            <div className="yk-lbl">PRODUCT DIMENSIONS</div>
            <div className="yk-hint" style={{ whiteSpace: 'pre-wrap' }}>{dimensionsText(d) || '—'}</div>
          </div>
          <div>
            <div className="yk-lbl">SUPPLY</div>
            <div className="yk-hint" style={{ whiteSpace: 'pre-wrap' }}>{supplyText(d) || '—'}</div>
          </div>
          <div>
            <div className="yk-lbl">LOAD</div>
            <div className="yk-hint" style={{ whiteSpace: 'pre-wrap' }}>{loadText(d) || '—'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
