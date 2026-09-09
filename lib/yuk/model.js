// Proje Yük Listesi — ortak veri modeli, hesaplamalar ve yardımcılar.

export const PHASES = [
  { value: '1F', label: 'Monofaze (1F ~230V)' },
  { value: '3F', label: 'Trifaze (3F ~400V)' },
  { value: 'DC', label: 'Doğru akım (DC)' },
  { value: 'POE', label: 'PoE ile beslenen' },
  { value: 'PASIF', label: 'Pasif / beslemesiz' },
];
export const phaseLabel = (v) => PHASES.find((p) => p.value === v)?.label || v || '—';

export const DEFAULT_CATEGORIES = [
  'Speaker', 'Subwoofer', 'Amplifier', 'DSP Amplifier', 'Network Amplifier',
  'Audio Matrix', 'Controller', 'Touch Panel', 'Keypad', 'Access Point',
  'Switch', 'Router', 'Firewall', 'Server / NVR', 'Camera', 'TV / Display',
  'Projector', 'Media Player', 'KNX Cihazı', 'Dimmer / Röle', 'LED Driver',
  'UPS / Güç', 'Rack / Kabinet', 'Anten / Uydu', 'Diğer',
];

export const emptyDevice = () => ({
  brand: '', model: '', name: '', category: '', photo_url: null,
  width_mm: null, depth_mm: null, height_mm: null, weight_kg: null,
  dimensions_text: '',
  power_w: null, voltage_v: null, current_a: null, phase: '1F', power_factor: null,
  supply_text: '', load_text: '',
  list_price: null, currency: 'EUR', cost_price: null,
  supplier_discount: null, supplier: '',
  specs: [], notes: '', archived: false,
});

/* ───────────────────────── Sayı yardımcıları ───────────────────────── */

export function num(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export const fmt = (v, digits = 2) => {
  const n = num(v);
  if (n === null) return '—';
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
};

/** Cihaz pasif mi (yük hesabına girmez)? */
export const isPassive = (d) =>
  d?.phase === 'PASIF' || /^\s*n\/?a\b|pasif|passive/i.test(String(d?.load_text || ''));

/**
 * Serbest metinden elektriksel değerleri çıkarır.
 * Örn. "≈0.91 A @ 230 V (210 W max consumption)" → {a:0.91, v:230, w:210}
 * Eski listelerden gelen metinlerin de toplamlara katılmasını sağlar.
 */
export function parseElectrical(text) {
  const t = String(text || '');
  if (!t || /^\s*(n\/?a|-|—)/i.test(t)) return { a: null, v: null, w: null };
  const grab = (re) => {
    const hits = [...t.matchAll(re)]
      .map((m) => parseFloat(m[1].replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0);
    return hits.length ? hits : null;
  };
  const amps = grab(/(\d+(?:[.,]\d+)?)\s*A\b/gi);
  const watts = grab(/(\d+(?:[.,]\d+)?)\s*(?:k?W)\b/gi);
  const volts = grab(/(\d+(?:[.,]\d+)?)\s*V(?:AC|DC|~)?\b/gi);
  const kilo = /\d+(?:[.,]\d+)?\s*kW\b/i.test(t);
  return {
    a: amps ? Math.max(...amps) : null,
    // Aralık verilmişse (100–240 V) üst değer esas alınır
    v: volts ? Math.max(...volts) : null,
    w: watts ? (kilo ? Math.max(...watts) * 1000 : Math.max(...watts)) : null,
  };
}

/** Cihazın serbest metinlerinden türetilen elektriksel değerler. */
function parsedOf(d) {
  if (!d) return { a: null, v: null, w: null };
  const load = parseElectrical(d.load_text);
  const supply = parseElectrical(d.supply_text);
  return {
    a: load.a ?? supply.a,
    v: supply.v ?? load.v,
    w: load.w ?? supply.w,
  };
}

/** Güç (W) — girilmemişse gerilim/akım/fazdan, o da yoksa serbest metinden türetilir. */
export function devicePowerW(d) {
  if (isPassive(d)) return 0;
  const pf = num(d?.power_factor) ?? 1;
  const fromVI = (v, i) =>
    v === null || i === null ? null : (d?.phase === '3F' ? Math.sqrt(3) * v * i * pf : v * i * pf);

  // 1) Doğrudan girilen güç
  const direct = num(d?.power_w);
  if (direct !== null) return direct;
  // 2) Girilen gerilim × akım
  const own = fromVI(num(d?.voltage_v), num(d?.current_a));
  if (own !== null) return own;
  // 3) Serbest metinde yazan güç (üretici değeri)
  const p = parsedOf(d);
  if (p.w !== null) return p.w;
  // 4) Serbest metinden türetilen gerilim × akım
  return fromVI(num(d?.voltage_v) ?? p.v, num(d?.current_a) ?? p.a);
}

/** Akım (A) — girilmemişse güç/gerilim/fazdan türetilir. */
export function deviceCurrentA(d) {
  if (isPassive(d)) return 0;
  const direct = num(d?.current_a);
  if (direct !== null) return direct;
  const parsed = parsedOf(d);
  if (parsed.a !== null) return parsed.a;
  const v = num(d?.voltage_v) ?? parsed.v;
  const p = num(d?.power_w) ?? parsed.w;
  if (v === null || p === null || v === 0) return null;
  const pf = num(d?.power_factor) ?? 1;
  return d?.phase === '3F' ? p / (Math.sqrt(3) * v * pf) : p / (v * pf);
}

/* ───────────────────────── Metin üreticiler ───────────────────────── */

/** Excel "PRODUCT DIMENSIONS" hücresi. Serbest metin varsa o kullanılır. */
export function dimensionsText(d) {
  if (d?.dimensions_text?.trim()) return d.dimensions_text.trim();
  const w = num(d?.width_mm), h = num(d?.height_mm), dp = num(d?.depth_mm);
  const parts = [];
  if (w !== null) parts.push(`G ${fmt(w, 1)} mm`);
  if (dp !== null) parts.push(`D ${fmt(dp, 1)} mm`);
  if (h !== null) parts.push(`Y ${fmt(h, 1)} mm`);
  let s = parts.join(' × ');
  const kg = num(d?.weight_kg);
  if (kg !== null) s += (s ? '\n' : '') + `${fmt(kg, 2)} kg`;
  return s;
}

/** Excel "SUPPLY" hücresi. */
export function supplyText(d) {
  if (d?.supply_text?.trim()) return d.supply_text.trim();
  if (isPassive(d)) return 'N/A – Pasif';
  if (d?.phase === 'POE') return 'PoE ile beslenir';
  const v = num(d?.voltage_v);
  if (v === null) return '';
  if (d?.phase === 'DC') return `DC ${fmt(v, 0)} V`;
  return d?.phase === '3F' ? `${fmt(v, 0)} V AC, 3F, 50/60 Hz` : `${fmt(v, 0)} V AC, 50/60 Hz`;
}

/** Excel "LOAD" hücresi. */
export function loadText(d) {
  if (d?.load_text?.trim()) return d.load_text.trim();
  if (isPassive(d)) return 'N/A – Pasif';
  const p = devicePowerW(d), i = deviceCurrentA(d);
  if (p === null && i === null) return '';
  const bits = [];
  if (i !== null) bits.push(`${fmt(i, 2)} A`);
  if (p !== null) bits.push(`${fmt(p, 0)} W`);
  return bits.join(' / ');
}

/** Kısa cihaz başlığı. */
export const deviceTitle = (d) =>
  [d?.brand, d?.model].filter(Boolean).join(' ') || d?.name || 'İsimsiz cihaz';

/* ───────────────────────── Snapshot ───────────────────────── */

const SNAPSHOT_FIELDS = [
  'brand', 'model', 'name', 'category', 'photo_url',
  'width_mm', 'depth_mm', 'height_mm', 'weight_kg', 'dimensions_text',
  'power_w', 'voltage_v', 'current_a', 'phase', 'power_factor',
  'supply_text', 'load_text', 'specs', 'notes',
  // Fiyatlar da projeye dondurulur: kütüphanedeki zam eski teklifleri bozmaz.
  'list_price', 'currency', 'cost_price', 'supplier_discount', 'supplier',
];

/**
 * Cihazın projeye eklendiği andaki halini dondurur.
 * Kütüphanedeki kayıt sonradan değişse (hatta silinse) bile
 * proje satırı bu kopyayla çalışmaya devam eder.
 */
export function makeSnapshot(device) {
  const s = {};
  for (const f of SNAPSHOT_FIELDS) s[f] = device?.[f] ?? null;
  s.specs = Array.isArray(device?.specs) ? device.specs : [];
  s._device_id = device?.id || null;
  s._taken_at = new Date().toISOString();
  return s;
}

/** Snapshot ile kütüphanedeki güncel kayıt arasındaki farkları döndürür. */
export function snapshotDiff(snapshot, device) {
  if (!snapshot || !device) return [];
  const out = [];
  for (const f of SNAPSHOT_FIELDS) {
    const a = snapshot[f] ?? null;
    const b = device[f] ?? null;
    const same = f === 'specs'
      ? JSON.stringify(a || []) === JSON.stringify(b || [])
      : String(a ?? '') === String(b ?? '');
    if (!same) out.push({ field: f, old: a, now: b });
  }
  return out;
}

export const FIELD_LABELS = {
  list_price: 'Satış fiyatı', currency: 'Para birimi', cost_price: 'Maliyet',
  supplier_discount: 'Tedarikçi iskontosu', supplier: 'Tedarikçi',
  brand: 'Marka', model: 'Model', name: 'Cihaz adı', category: 'Cihaz tipi',
  photo_url: 'Fotoğraf', width_mm: 'En (mm)', depth_mm: 'Boy (mm)',
  height_mm: 'Yükseklik (mm)', weight_kg: 'Ağırlık (kg)',
  dimensions_text: 'Ölçü metni', power_w: 'Güç (W)', voltage_v: 'Gerilim (V)',
  current_a: 'Akım (A)', phase: 'Faz', power_factor: 'cos φ',
  supply_text: 'Besleme metni', load_text: 'Yük metni', specs: 'Teknik bilgiler',
  notes: 'Not',
};

/* ───────────────────────── Proje hesapları ───────────────────────── */

/**
 * Proje satırlarından mahal bazlı / cihaz bazlı özet ve toplam yükleri üretir.
 * @param rooms  [{id,name,sort_order}]
 * @param items  [{id,room_id,qty,snapshot,...}]
 */
export function computeProject(rooms, items) {
  const byRoom = [];
  const sortedRooms = [...(rooms || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'tr')
  );

  let totalQty = 0, totalW = 0, totalA = 0;
  let passiveQty = 0, unknownQty = 0;

  for (const room of sortedRooms) {
    const rItems = (items || [])
      .filter((it) => it.room_id === room.id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    let rQty = 0, rW = 0, rA = 0;
    const lines = rItems.map((it) => {
      const s = it.snapshot || {};
      const qty = num(it.qty) || 0;
      const p = isPassive(s) ? 0 : devicePowerW(s);
      const i = isPassive(s) ? 0 : deviceCurrentA(s);
      rQty += qty;
      if (p !== null) rW += p * qty; else if (!isPassive(s)) unknownQty += qty;
      if (i !== null) rA += i * qty;
      if (isPassive(s)) passiveQty += qty;
      return {
        ...it, qty, snap: s,
        unitW: p, unitA: i,
        totalW: p === null ? null : p * qty,
        totalA: i === null ? null : i * qty,
      };
    });

    totalQty += rQty; totalW += rW; totalA += rA;
    byRoom.push({ room, lines, qty: rQty, watt: rW, amp: rA });
  }

  // Cihaz bazlı toplamlar (marka+model+ad anahtarıyla)
  const map = new Map();
  for (const g of byRoom) {
    for (const l of g.lines) {
      const s = l.snap;
      const key = [s.brand, s.model, s.name].map((x) => (x || '').trim().toLowerCase()).join('|');
      const cur = map.get(key) || {
        key, snap: s, qty: 0, watt: 0, amp: 0, rooms: [], hasUnknown: false,
      };
      cur.qty += l.qty;
      if (l.totalW === null) cur.hasUnknown = !isPassive(s); else cur.watt += l.totalW;
      if (l.totalA !== null) cur.amp += l.totalA;
      cur.rooms.push({ name: g.room.name, qty: l.qty });
      map.set(key, cur);
    }
  }
  const byDevice = [...map.values()].sort((a, b) => b.qty - a.qty);

  return {
    byRoom, byDevice,
    totals: {
      rooms: sortedRooms.length,
      lines: (items || []).length,
      qty: totalQty,
      distinct: byDevice.length,
      watt: totalW,
      amp: totalA,
      kw: totalW / 1000,
      passiveQty, unknownQty,
    },
  };
}

/* ───────────────── Teklif (fiyat) hesapları ───────────────── */

export const CURRENCIES = [
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'USD', symbol: '$', label: 'ABD Doları' },
  { code: 'TRY', symbol: '₺', label: 'Türk Lirası' },
  { code: 'GBP', symbol: '£', label: 'Sterlin' },
];
export const currencySymbol = (c) => CURRENCIES.find((x) => x.code === c)?.symbol || c || '€';

/** Para biçimlendirme (Türkçe ayraçlarla). */
export function money(v, currency = 'EUR', digits = 2) {
  const n = num(v);
  if (n === null) return '—';
  return `${currencySymbol(currency)} ${n.toLocaleString('tr-TR', {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  })}`;
}

/** Satırın birim satış fiyatı: satır override'ı > anlık görüntüdeki liste fiyatı. */
export function unitPriceOf(item) {
  const own = num(item?.unit_price);
  if (own !== null) return own;
  return num(item?.snapshot?.list_price);
}

/** Satırın birim maliyeti: maliyet girilmişse o, yoksa liste fiyatına tedarikçi iskontosu. */
export function unitCostOf(item) {
  const s = item?.snapshot || {};
  const cost = num(s.cost_price);
  if (cost !== null) return cost;
  const list = num(s.list_price);
  const disc = num(s.supplier_discount);
  if (list === null) return null;
  return disc === null ? null : list * (1 - disc);
}

/**
 * Proje satırlarından teklif tablosunu üretir.
 * Mahal grupları, ara toplamlar, genel toplam, KDV ve kârlılık hesaplanır.
 *
 * @param rooms   [{id,name,sort_order}]
 * @param items   [{id,room_id,qty,snapshot,unit_price,line_discount,is_service}]
 * @param opts    { markup, vatRate, currency, fxRate }
 */
export function computeQuote(rooms, items, opts = {}) {
  const markup = num(opts.markup) ?? 0;
  const vatRate = num(opts.vatRate) ?? 0;
  const currency = opts.currency || 'EUR';
  const fxRate = num(opts.fxRate);

  const sortedRooms = [...(rooms || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'tr')
  );

  const groups = [];
  let subtotal = 0, totalCost = 0, missingPrice = 0;

  for (const room of sortedRooms) {
    const rItems = (items || [])
      .filter((it) => it.room_id === room.id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    if (!rItems.length) continue;

    let gTotal = 0, gCost = 0;
    const lines = rItems.map((it) => {
      const qty = num(it.qty) || 0;
      const base = unitPriceOf(it);
      const lineDisc = num(it.line_discount) ?? 0;
      // Genel fiyat farkı ve satır iskontosu birlikte uygulanır
      const unit = base === null ? null : base * (1 + markup) * (1 - lineDisc);
      const total = unit === null ? null : unit * qty;
      const cost = unitCostOf(it);
      const costTotal = cost === null ? null : cost * qty;

      if (total === null) missingPrice += 1; else gTotal += total;
      if (costTotal !== null) gCost += costTotal;

      return {
        ...it, qty, snap: it.snapshot || {},
        basePrice: base, unitPrice: unit, lineTotal: total,
        unitCost: cost, costTotal,
      };
    });

    subtotal += gTotal;
    totalCost += gCost;
    groups.push({ room, lines, total: gTotal, cost: gCost });
  }

  const vat = subtotal * vatRate;
  const profit = subtotal - totalCost;

  return {
    groups,
    currency,
    totals: {
      lines: groups.reduce((a, g) => a + g.lines.length, 0),
      qty: groups.reduce((a, g) => a + g.lines.reduce((b, l) => b + l.qty, 0), 0),
      subtotal,            // KDV hariç genel toplam
      vat,
      grand: subtotal + vat,
      cost: totalCost,
      profit,
      margin: subtotal > 0 ? profit / subtotal : 0,
      missingPrice,
      subtotalLocal: fxRate ? subtotal * fxRate : null,
      fxRate,
      vatRate,
      markup,
    },
  };
}
