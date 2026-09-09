// Excel biçim tarifi (spec): yüklenen örnek dosyadan çıkarılır, yeni projelerde
// birebir yeniden uygulanır. Bu dosya hem sunucu hem tarayıcı tarafında kullanılır.

/** Bir sütunun yük listesindeki anlamı. */
export const ROLES = [
  { value: 'location',    label: 'Mahal / Lokasyon' },
  { value: 'brand',       label: 'Marka' },
  { value: 'model',       label: 'Model / Ürün kodu' },
  { value: 'name',        label: 'Cihaz adı / açıklama' },
  { value: 'photo',       label: 'Fotoğraf' },
  { value: 'category',    label: 'Cihaz tipi' },
  { value: 'qty',         label: 'Adet' },
  { value: 'dimensions',  label: 'Ölçüler' },
  { value: 'supply',      label: 'Besleme / gerilim' },
  { value: 'load',        label: 'Yük (birim)' },
  { value: 'power_w',     label: 'Güç — W (sayısal)' },
  { value: 'current_a',   label: 'Akım — A (sayısal)' },
  { value: 'total_power', label: 'Toplam güç (formül)' },
  { value: 'total_current', label: 'Toplam akım (formül)' },
  { value: 'price',       label: 'Birim fiyat' },
  { value: 'total_price', label: 'Satır toplamı (formül)' },
  { value: 'note',        label: 'Not' },
  { value: 'index',       label: 'Sıra no' },
  { value: 'none',        label: '— (boş bırak)' },
];
export const roleLabel = (r) => ROLES.find((x) => x.value === r)?.label || r;

const norm = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/[İI]/g, 'I')
    .replace(/[ĞG]/g, 'G')
    .replace(/[ÜU]/g, 'U')
    .replace(/[ŞS]/g, 'S')
    .replace(/[ÖO]/g, 'O')
    .replace(/[ÇC]/g, 'C');

/** Başlık metninden rol tahmini (uzun eşleşmeler önce denenir). */
const ROLE_HINTS = [
  ['total_power', ['TOPLAM GUC', 'TOTAL POWER', 'TOTAL WATT', 'TOPLAM W']],
  ['total_current', ['TOPLAM AKIM', 'TOTAL CURRENT', 'TOTAL AMP', 'TOPLAM YUK', 'TOTAL LOAD']],
  ['location', ['LOCATION', 'MAHAL', 'LOKASYON', 'ODA', 'ROOM', 'ZONE', 'BOLGE', 'AREA', 'YER']],
  ['photo', ['PRODUCT PHOTO', 'PHOTO', 'IMAGE', 'PICTURE', 'FOTOGRAF', 'FOTO', 'GORSEL', 'RESIM']],
  ['qty', ['NUMBER OF PRODUCT', 'QUANTITY', 'QTY', 'ADET', 'MIKTAR', 'PCS', 'AMOUNT']],
  ['dimensions', ['PRODUCT DIMENSIONS', 'DIMENSIONS', 'DIMENSION', 'SIZE', 'OLCU', 'OLCULER', 'EBAT']],
  ['category', ['PRODUCT TYPE', 'TYPE', 'CIHAZ TIPI', 'TIP', 'URUN TIPI', 'KATEGORI', 'CATEGORY']],
  ['name', ['PRODUCT DETAIL', 'PRODUCT DESCRIPTION', 'DESCRIPTION', 'DEVICES', 'DEVICE', 'CIHAZ',
            'URUN DETAY', 'ACIKLAMA', 'DETAIL', 'PRODUCT NAME', 'URUN ADI', 'CIHAZ ADI', 'MALZEME']],
  ['model', ['PRODUCT CODE', 'MODEL', 'CODE', 'KOD', 'URUN KODU', 'PART NO', 'REF']],
  ['brand', ['BRAND', 'MARKA', 'MANUFACTURER', 'URETICI', 'MARKASI']],
  ['power_w', ['POWER (W)', 'GUC (W)', 'WATT', 'POWER W']],
  ['current_a', ['CURRENT (A)', 'AKIM (A)', 'AMPER', 'AMPERAGE']],
  ['supply', ['SUPPLY', 'BESLEME', 'VOLTAGE', 'GERILIM', 'VOLTAJ', 'POWER SUPPLY', 'GIRIS']],
  ['load', ['LOAD', 'YUK', 'CONSUMPTION', 'TUKETIM', 'POWER', 'GUC', 'CURRENT', 'AKIM']],
  ['total_price', ['TOTAL PRICE', 'TOPLAM FIYAT', 'TUTAR', 'SATIR TOPLAMI', 'TOPLAM TUTAR']],
  ['price', ['UNIT PRICE', 'BIRIM FIYAT', 'PRICE', 'FIYAT', 'BIRIM']],
  ['note', ['NOTE', 'NOT', 'NOTES', 'REMARK', 'ACIKLAMALAR']],
  ['index', ['NO', 'SIRA', 'SIRA NO', '#', 'ITEM']],
];

export function guessRole(header) {
  const h = norm(header);
  if (!h) return 'none';
  for (const [role, keys] of ROLE_HINTS) {
    if (keys.some((k) => h === k)) return role;
  }
  for (const [role, keys] of ROLE_HINTS) {
    if (keys.some((k) => h.includes(k))) return role;
  }
  return 'none';
}

/**
 * Rol listesini bütün olarak düzeltir.
 * En sık karışan durum: "MODEL" + "CODE" yan yana ise MODEL aslında markadır
 * (ARES formatı: MODEL = BOWERS & WILKINS, CODE = CCM362).
 */
export function reconcileRoles(columns) {
  const cols = columns.map((c) => ({ ...c }));
  const hasBrand = cols.some((c) => c.role === 'brand');
  if (!hasBrand) {
    for (let i = 0; i < cols.length - 1; i++) {
      if (norm(cols[i].header) === 'MODEL' && norm(cols[i + 1].header) === 'CODE') {
        cols[i].role = 'brand';
        cols[i + 1].role = 'model';
        break;
      }
    }
  }
  // Aynı rol iki kez atanmışsa ikincisini serbest bırak (fotoğraf/none hariç)
  const seen = new Set();
  for (const c of cols) {
    if (c.role === 'none') continue;
    if (seen.has(c.role)) c.role = 'none';
    else seen.add(c.role);
  }
  return cols;
}

/* ───────────────── Renk yardımcıları (tema renkleri dâhil) ───────────────── */

// Office standart tema paleti — `theme` indeksinin karşılığı.
export const THEME_PALETTE = [
  'FFFFFF', // 0  Arka plan 1
  '000000', // 1  Metin 1
  'E7E6E6', // 2  Arka plan 2
  '44546A', // 3  Metin 2
  '4472C4', // 4  Vurgu 1
  'ED7D31', // 5  Vurgu 2
  'A5A5A5', // 6  Vurgu 3
  'FFC000', // 7  Vurgu 4
  '5B9BD5', // 8  Vurgu 5
  '70AD47', // 9  Vurgu 6
  '0563C1', // 10 Köprü
  '954F72', // 11 İzlenmiş köprü
];

/** OOXML tint uygulaması: pozitif değer açar, negatif değer koyulaştırır. */
export function applyTint(hex, tint) {
  if (!tint) return hex;
  const n = parseInt(hex, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(...rgb), min = Math.min(...rgb);
  let l = (max + min) / 2;
  let h = 0, sat = 0;
  if (max !== min) {
    const d = max - min;
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rgb[0]) h = ((rgb[1] - rgb[2]) / d + (rgb[1] < rgb[2] ? 6 : 0)) / 6;
    else if (max === rgb[1]) h = ((rgb[2] - rgb[0]) / d + 2) / 6;
    else h = ((rgb[0] - rgb[1]) / d + 4) / 6;
  }
  l = tint > 0 ? l * (1 - tint) + tint : l * (1 + tint);
  l = Math.min(1, Math.max(0, l));

  const hue = (p, q, t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let out;
  if (sat === 0) out = [l, l, l];
  else {
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat;
    const p = 2 * l - q;
    out = [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
  }
  return out
    .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** Bir renk nesnesini (#RRGGBB) CSS rengine çevirir; bilinmiyorsa null. */
export function colorToCss(color) {
  if (!color) return null;
  if (color.argb) {
    const a = String(color.argb);
    return '#' + (a.length === 8 ? a.slice(2) : a);
  }
  if (color.theme !== undefined) {
    const base = THEME_PALETTE[color.theme] || 'FFFFFF';
    return '#' + applyTint(base, color.tint || 0);
  }
  return null;
}

/** Dolgu nesnesini CSS rengine çevirir. */
export const fillToCss = (fill) =>
  fill && fill.type === 'pattern' && fill.pattern === 'solid' ? colorToCss(fill.fgColor) : null;

/** ARGB dizesinden düz dolgu nesnesi. */
export const solidFill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

/* ───────────── Varsayılan şablon: TMS standart yük listesi ───────────── */

const HDR_BLUE = 'FF1F4E78';
const HDR_GRAY = 'FF404040';
const BODY_BLUE = 'FFD9EAF7';
const BODY_GREEN = 'FFE2F0D9';
const BODY_YELLOW = 'FFFFF2CC';

const headerStyle = (argb) => ({
  font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
  fill: { type: 'pattern', pattern: 'solid', fgColor: { argb } },
  alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  border: {
    top: { style: 'medium' }, left: { style: 'medium' },
    bottom: { style: 'medium' }, right: { style: 'medium' },
  },
});

const bodyStyle = (opts = {}) => ({
  font: { name: 'Calibri', size: 10, bold: !!opts.bold },
  alignment: {
    horizontal: opts.horizontal || null,
    vertical: opts.vertical || 'middle',
    wrapText: true,
  },
  border: {
    top: { style: 'thin' }, left: { style: 'thin' },
    bottom: { style: 'thin' }, right: { style: 'thin' },
  },
});

/** Uygulamayla birlikte gelen, yüklediğiniz listelerden çıkarılmış standart biçim. */
export function defaultSpec() {
  const cols = [
    { header: 'LOCATION',          role: 'location',   width: 34, hdr: HDR_BLUE, body: bodyStyle({ bold: true, horizontal: 'center' }), fill: 'group' },
    { header: 'PRODUCT CODE',      role: 'model',      width: 24, hdr: HDR_BLUE, body: bodyStyle({ bold: true, horizontal: 'center' }), fill: 'group' },
    { header: 'BRAND',             role: 'brand',      width: 22, hdr: HDR_BLUE, body: bodyStyle({ horizontal: 'center' }), fill: 'group' },
    { header: 'PRODUCT DETAIL',    role: 'name',       width: 55, hdr: HDR_BLUE, body: bodyStyle({}), fill: 'group' },
    { header: 'PRODUCT PHOTO',     role: 'photo',      width: 22, hdr: HDR_BLUE, body: bodyStyle({ horizontal: 'center' }), fill: 'group' },
    { header: 'PRODUCT TYPE',      role: 'category',   width: 25, hdr: HDR_BLUE, body: bodyStyle({ horizontal: 'center' }), fill: 'group' },
    { header: 'NUMBER OF PRODUCT', role: 'qty',        width: 18, hdr: HDR_BLUE, body: bodyStyle({ horizontal: 'center' }), fill: 'group' },
    { header: 'PRODUCT DIMENSIONS',role: 'dimensions', width: 54, hdr: HDR_GRAY, body: bodyStyle({ vertical: 'top' }), fill: BODY_GREEN },
    { header: 'SUPPLY',            role: 'supply',     width: 38, hdr: HDR_GRAY, body: bodyStyle({ vertical: 'top' }), fill: BODY_YELLOW },
    { header: 'LOAD',              role: 'load',       width: 42, hdr: HDR_GRAY, body: bodyStyle({ vertical: 'top' }), fill: BODY_YELLOW },
  ];

  return {
    version: 1,
    name: 'TMS Standart Yük Listesi',
    sheetName: 'MAIN SYSTEM PRODUCT DETAIL',
    titleRow: null,
    headerRowHeight: 33.95,
    bodyRowHeight: 92.1,
    groupFills: [BODY_BLUE, BODY_GREEN, BODY_YELLOW].map(solidFill),
    columns: cols.map((c, i) => ({
      index: i,
      header: c.header,
      role: c.role,
      width: c.width,
      headerStyle: headerStyle(c.hdr),
      bodyStyle: c.body,
      fillMode: c.fill === 'group' ? 'group' : 'fixed',
      fixedFill: c.fill === 'group' ? null : solidFill(c.fill),
    })),
    options: {
      showGridLines: false,
      freezeHeader: true,
      autoFilter: true,
      mergeLocation: false,
      totalsRow: true,
      orientation: 'landscape',
      fitToWidth: true,
      photoMaxPx: 600,
      photoPaddingPx: 6,
    },
  };
}

/** Spec üzerinde rol → sütun indeksi araması. */
export const colByRole = (spec, role) =>
  (spec?.columns || []).find((c) => c.role === role) || null;

/** Spec'in yük listesi mi teklif mi olduğunu sütun rollerinden anlar. */
export const specKind = (spec) =>
  (spec?.columns || []).some((c) => c.role === 'price' || c.role === 'total_price')
    ? 'teklif' : 'yuk';
