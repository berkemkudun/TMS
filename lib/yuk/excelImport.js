// Mevcut Excel dosyalarından (yük listesi veya teklif) cihaz kütüphanesine
// aktarılacak ürünleri çıkarır. Sadece sunucu tarafında çalışır.

import ExcelJS from 'exceljs';
import { analyzeTemplate } from './excelAnalyze';

const txt = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('');
    if (v.text) return String(v.text);
    if (v.result !== undefined) return String(v.result);
    if (v.formula !== undefined) return '';
    return '';
  }
  return String(v);
};

/** Hücreden sayı okur (formül sonucu ve "1.234,56" gibi metinler dâhil). */
function numOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'object') {
    if (typeof v.result === 'number') return v.result;
    return numOf(v.result ?? v.text ?? null);
  }
  let s = String(v).replace(/[^\d.,-]/g, '').trim();
  if (!s) return null;
  // Türkçe biçim: 1.234,56 → 1234.56 · İngilizce: 1,234.56 → 1234.56
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/** Para birimini hücre biçiminden tahmin eder. */
function currencyOf(cell) {
  const f = String(cell?.numFmt || '');
  if (/€|EUR/i.test(f)) return 'EUR';
  if (/\$|USD/i.test(f)) return 'USD';
  if (/₺|TRY|TL/i.test(f)) return 'TRY';
  if (/£|GBP/i.test(f)) return 'GBP';
  return null;
}

/**
 * Excel dosyasından ürünleri çıkarır.
 * Sütun anlamları başlıklardan otomatik bulunur (analyzeTemplate ile aynı sözlük).
 *
 * @param {Buffer} buffer
 * @param {string} filename
 * @param {object} override  { [role]: columnIndex } — kullanıcı düzeltmesi
 * @returns {Promise<{spec, rows, sheet}>}
 */
export async function extractDevices(buffer, filename = '', override = null) {
  const spec = await analyzeTemplate(buffer, filename);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets.find((w) => w.name === spec.sheetName) || wb.worksheets[0];

  // rol → 1 tabanlı sütun
  const map = {};
  for (const c of spec.columns) if (c.role !== 'none') map[c.role] = c.index + 1;
  if (override) for (const [role, idx] of Object.entries(override)) {
    if (idx === null || idx === undefined || idx === '') delete map[role];
    else map[role] = Number(idx) + 1;
  }

  const get = (row, role) => (map[role] ? txt(row.getCell(map[role]).value).trim() : '');
  const getNum = (row, role) => (map[role] ? numOf(row.getCell(map[role]).value) : null);

  const headerRow = spec.stats?.headerRow || 1;
  const rows = [];
  const seen = new Set();
  let currency = null;

  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const brand = get(row, 'brand');
    const model = get(row, 'model');
    const name = get(row, 'name');
    if (!brand && !model && !name) continue;

    if (!model && !brand) continue;   // yalnızca açıklama varsa ürün değildir

    // Ara toplam, ödeme koşulu, not gibi ürün olmayan satırları ele
    const NOT_PRODUCT = /^(ARA TOPLAM|TOPLAM|TOTAL|GENEL TOPLAM|SUBTOTAL|PROJECT DETAILS|PAYMENT|ÖDEME|ODEME|KDV|VAT|NOT|NOTE|AÇIKLAMA)\b/;
    const head = `${model} ${brand}`.trim().toLocaleUpperCase('tr-TR');
    if (NOT_PRODUCT.test(head)) continue;
    // Marka/model alanı bir cümle uzunluğundaysa ürün satırı değildir
    if (model.length > 45 || brand.length > 45) continue;
    if (model.includes('\n') && model.length > 30) continue;

    const key = `${brand.toLocaleUpperCase('tr-TR')}|${model.toLocaleUpperCase('tr-TR')}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (!currency && map.price) currency = currencyOf(row.getCell(map.price));

    rows.push({
      brand, model, name,
      category: get(row, 'category'),
      dimensions_text: get(row, 'dimensions'),
      supply_text: get(row, 'supply'),
      load_text: get(row, 'load'),
      list_price: getNum(row, 'price'),
      power_w: getNum(row, 'power_w'),
      current_a: getNum(row, 'current_a'),
      _row: r,
    });
  }

  return {
    spec: {
      sheetName: spec.sheetName,
      headerRow,
      columns: spec.columns.map((c) => ({ index: c.index, header: c.header, role: c.role })),
    },
    currency: currency || 'EUR',
    rows,
  };
}
