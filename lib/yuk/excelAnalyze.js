// Yüklenen örnek Excel dosyasından biçim tarifi (spec) çıkarır.
// Sadece sunucu tarafında çalışır (exceljs).

import ExcelJS from 'exceljs';
import { guessRole, reconcileRoles, defaultSpec } from './excelSpec';

// Teklif formlarında başlık bloğu uzun olabildiği için tablo başlığı
// dosyanın 20-25. satırına kadar inebiliyor.
const MAX_SCAN_ROWS = 30;

const txt = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((r) => r.text).join('');
    if (v.text) return String(v.text);
    if (v.result !== undefined) return String(v.result);
    return '';
  }
  return String(v);
};

/** Renk nesnesini karşılaştırılabilir bir anahtara indirger. */
const colorKey = (c) => {
  if (!c) return '';
  if (c.argb) return `argb:${c.argb}`;
  if (c.theme !== undefined) return `theme:${c.theme}:${c.tint ?? 0}`;
  if (c.indexed !== undefined) return `idx:${c.indexed}`;
  return '';
};
const fillKey = (f) => (f && f.type === 'pattern' && f.pattern === 'solid' ? colorKey(f.fgColor) : '');

/**
 * Bir sütunun satırlarının bu oranı aynı renkteyse, renk mahal grubuna değil
 * sütunun kendisine aittir (ör. SUPPLY/LOAD sütunlarının kendi rengi).
 */
const DOMINANT_FILL_RATIO = 0.55;

/** Beyaz / tema-0 dolgular "renk yok" sayılır; gruplama bunlara bakmaz. */
const BLANK_FILLS = new Set(['', 'theme:0:0', 'argb:FFFFFFFF', 'argb:00000000', 'argb:FFFFFF']);
const isBlankFill = (k) => BLANK_FILLS.has(k);

/** ExcelJS stilini JSON'a güvenle kopyalar. */
const cloneStyle = (st) => {
  if (!st) return {};
  const out = {};
  if (st.font) out.font = JSON.parse(JSON.stringify(st.font));
  if (st.fill && st.fill.type === 'pattern') out.fill = JSON.parse(JSON.stringify(st.fill));
  if (st.alignment) out.alignment = JSON.parse(JSON.stringify(st.alignment));
  if (st.border) out.border = JSON.parse(JSON.stringify(st.border));
  if (st.numFmt) out.numFmt = st.numFmt;
  return out;
};

/** İçinde en çok veri olan sayfayı seçer. */
function pickSheet(wb) {
  let best = null, bestScore = -1;
  wb.eachSheet((ws) => {
    if (ws.state === 'hidden' || ws.state === 'veryHidden') return;
    let filled = 0;
    ws.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (c) => { if (txt(c.value).trim()) filled++; });
    });
    const score = filled + (/(PRODUCT|DETAIL|LIST|DIMENSION|YUK|YÜK|MALZEME)/i.test(ws.name) ? 500 : 0);
    if (score > bestScore) { bestScore = score; best = ws; }
  });
  return best;
}

/**
 * Başlık satırını bulur: farklı sütun rollerine en çok uyan satır.
 * Birleştirilmiş bant satırlarında (ör. "PROJECT DETAILS") exceljs her hücreye
 * aynı değeri döndürdüğü için puanlama hücre değil BENZERSİZ ROL sayar.
 */
function findHeaderRow(ws) {
  let best = { row: 1, score: -1, cells: [] };
  const limit = Math.min(ws.rowCount || MAX_SCAN_ROWS, MAX_SCAN_ROWS);
  for (let r = 1; r <= limit; r++) {
    const row = ws.getRow(r);
    const cells = [];
    const roles = new Set();
    const values = new Set();
    for (let c = 1; c <= Math.max(ws.columnCount || 0, 1); c++) {
      const v = txt(row.getCell(c).value).trim();
      cells.push(v);
      if (!v) continue;
      values.add(v);
      const role = guessRole(v);
      if (role !== 'none') roles.add(role);
    }
    const score = roles.size * 10 + values.size;
    if (values.size >= 2 && score > best.score) best = { row: r, score, cells };
  }
  return best;
}

/** Fotoğrafların hangi sütunda olduğunu bulur. */
function photoColumnIndex(ws) {
  try {
    const imgs = ws.getImages ? ws.getImages() : [];
    const tally = new Map();
    for (const im of imgs) {
      const col = Math.round(im?.range?.tl?.nativeCol ?? im?.range?.tl?.col ?? -1);
      if (col >= 0) tally.set(col, (tally.get(col) || 0) + 1);
    }
    let best = -1, bestN = 0;
    for (const [col, n] of tally) if (n > bestN) { bestN = n; best = col; }
    return bestN >= 2 ? best : -1; // 0 tabanlı
  } catch { return -1; }
}

/**
 * Örnek dosyayı çözümleyip spec üretir.
 * @param {Buffer} buffer  .xlsx içeriği
 * @param {string} filename
 */
export async function analyzeTemplate(buffer, filename = '') {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const ws = pickSheet(wb);
  if (!ws) throw new Error('Çalışma kitabında okunabilir bir sayfa bulunamadı.');

  const hdr = findHeaderRow(ws);
  if (hdr.score <= 0) throw new Error('Başlık satırı bulunamadı. Dosyanın ilk satırlarında sütun başlıkları olmalı.');

  const headerRowIdx = hdr.row;
  const headerRow = ws.getRow(headerRowIdx);

  // Son dolu sütun
  let lastCol = 0;
  hdr.cells.forEach((v, i) => { if (v.trim()) lastCol = i + 1; });
  lastCol = Math.max(lastCol, ws.columnCount || 0);
  // Başlıksız kuyruk sütunlarını at
  while (lastCol > 1 && !txt(headerRow.getCell(lastCol).value).trim()) lastCol--;

  // Gövde satırları (en fazla 60 satır incelenir)
  const bodyRows = [];
  const lastRow = Math.min(ws.rowCount || headerRowIdx, headerRowIdx + 60);
  for (let r = headerRowIdx + 1; r <= lastRow; r++) {
    const row = ws.getRow(r);
    let filled = 0;
    for (let c = 1; c <= lastCol; c++) if (txt(row.getCell(c).value).trim()) filled++;
    if (filled >= 2) bodyRows.push(row);
  }

  // Sondaki "TOPLAM / TOTAL" satırı biçim örneği değildir, çıkar.
  if (bodyRows.length > 2) {
    const lastText = txt(bodyRows[bodyRows.length - 1].getCell(1).value).trim();
    if (/^(TOPLAM|TOTAL|GENEL TOPLAM|SUM)\b/i.test(lastText)) bodyRows.pop();
  }

  // Başlık üstünde birleştirilmiş bir başlık/kapak satırı var mı?
  let titleRow = null;
  if (headerRowIdx > 1) {
    for (let r = 1; r < headerRowIdx; r++) {
      const t = txt(ws.getRow(r).getCell(1).value).trim();
      if (t) {
        titleRow = {
          text: t,
          height: ws.getRow(r).height || null,
          style: cloneStyle(ws.getRow(r).getCell(1).style),
        };
        break;
      }
    }
  }

  // Gövdedeki dolgu renklerini topla
  const keyToFill = new Map();
  for (const row of bodyRows) {
    for (let c = 1; c <= lastCol; c++) {
      const f = row.getCell(c).fill;
      const k = fillKey(f);
      if (k && !keyToFill.has(k)) keyToFill.set(k, JSON.parse(JSON.stringify(f)));
    }
  }

  // Mahal sütununu başlıklardan önceden kestir (renk döngüsü için referans).
  const preRoles = reconcileRoles(
    hdr.cells.slice(0, lastCol).map((h, i) => ({ index: i, header: h, role: guessRole(h) }))
  );
  const locIdx0 = Math.max(0, preRoles.findIndex((c) => c.role === 'location'));

  /**
   * Bir sütunda kullanılan renkleri ilk görülme sırasıyla döndürür.
   * (Mahal blokları çoğu dosyada dönüşümlü renklerle boyanmıştır.)
   */
  const paletteOf = (c) => {
    const seen = [];
    for (const row of bodyRows) {
      const k = fillKey(row.getCell(c).fill);
      if (isBlankFill(k) || seen.includes(k)) continue;
      seen.push(k);
      if (seen.length >= 6) break;
    }
    return seen;
  };

  // Renk döngüsü: önce mahal sütunu, olmazsa en çok renk barındıran sütun.
  let refCycle = paletteOf(locIdx0 + 1);
  if (refCycle.length < 2) {
    for (let c = 1; c <= lastCol; c++) {
      const p = paletteOf(c);
      if (p.length > refCycle.length) refCycle = p;
    }
  }
  if (refCycle.length < 2) refCycle = [];
  const groupFills = refCycle.map((k) => keyToFill.get(k)).filter(Boolean);

  const photoCol0 = photoColumnIndex(ws);

  // Sütunları çıkar
  const columns = [];
  for (let c = 1; c <= lastCol; c++) {
    const header = txt(headerRow.getCell(c).value).replace(/\s+/g, ' ').trim();

    // Bu sütunda en sık kullanılan gövde stili
    const styleTally = new Map();
    const fillTally = new Map();
    for (const row of bodyRows) {
      const cell = row.getCell(c);
      const st = cloneStyle(cell.style);
      const sk = JSON.stringify({ f: st.font, a: st.alignment, b: st.border, n: st.numFmt });
      styleTally.set(sk, (styleTally.get(sk) || 0) + 1);
      const fk = fillKey(cell.fill);
      if (!isBlankFill(fk)) fillTally.set(fk, (fillTally.get(fk) || 0) + 1);
    }
    let bodyStyle = {};
    let bestN = 0;
    for (const [sk, n] of styleTally) {
      if (n > bestN) {
        bestN = n;
        const p = JSON.parse(sk);
        bodyStyle = { font: p.f, alignment: p.a, border: p.b, numFmt: p.n };
      }
    }

    // Dolgu davranışı:
    //  group → renk mahal gruplarıyla değişiyor
    //  fixed → sütun boyunca (neredeyse) tek renk
    //  none  → renk yok
    let fillMode = 'none', fixedFill = null;
    const nRows = Math.max(bodyRows.length, 1);
    const coloured = [...fillTally.values()].reduce((a, b) => a + b, 0);
    if (coloured / nRows >= 0.5) {
      let topKey = '', topN = 0;
      for (const [k, n] of fillTally) if (n > topN) { topN = n; topKey = k; }
      if (topN / nRows >= DOMINANT_FILL_RATIO || !groupFills.length) {
        // Sütun baştan sona (neredeyse) tek renk → sabit renk
        fillMode = 'fixed';
        fixedFill = keyToFill.get(topKey) || null;
      } else {
        // Renk blok blok değişiyor → mahal gruplarının rengi
        fillMode = 'group';
      }
    }

    let role = guessRole(header);
    if (photoCol0 === c - 1) role = 'photo';

    columns.push({
      index: c - 1,
      header,
      role,
      width: ws.getColumn(c).width || null,
      headerStyle: cloneStyle(headerRow.getCell(c).style),
      bodyStyle,
      fillMode,
      fixedFill,
    });
  }

  const reconciled = reconcileRoles(columns);
  // Fotoğraf sütunu yoksa ama başlık ipucu varsa yine de işaretle
  if (!reconciled.some((c) => c.role === 'photo') && photoCol0 >= 0 && reconciled[photoCol0]) {
    reconciled[photoCol0].role = 'photo';
  }

  // Gövde satır yüksekliğinin medyanı
  const heights = bodyRows.map((r) => r.height).filter((h) => h);
  heights.sort((a, b) => a - b);
  const bodyRowHeight = heights.length ? heights[Math.floor(heights.length / 2)] : null;

  const base = defaultSpec();
  const spec = {
    version: 1,
    name: filename.replace(/\.[a-z]+$/i, '') || ws.name,
    sheetName: ws.name,
    titleRow,
    headerRowHeight: headerRow.height || null,
    bodyRowHeight,
    groupFills,
    columns: reconciled,
    options: {
      ...base.options,
      showGridLines: ws.views?.[0]?.showGridLines !== false,
      freezeHeader: ws.views?.[0] ? ws.views[0].state === 'frozen' : true,
      autoFilter: !!ws.autoFilter,
      mergeLocation: hasVerticalMerge(ws, 1),
      orientation: ws.pageSetup?.orientation || 'landscape',
      fitToWidth: !!ws.pageSetup?.fitToWidth,
    },
    stats: {
      sheets: wb.worksheets.length,
      bodyRowsSeen: bodyRows.length,
      headerRow: headerRowIdx,
      columns: columns.length,
      images: (() => { try { return (ws.getImages() || []).length; } catch { return 0; } })(),
    },
  };
  return spec;
}

/** Bir sütunda dikey hücre birleştirmesi kullanılmış mı? */
function hasVerticalMerge(ws, colNumber) {
  try {
    const ranges = ws.model?.merges || [];
    return ranges.some((r) => {
      const m = String(r).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
      if (!m) return false;
      const sameCol = m[1] === m[3];
      const letter = ws.getColumn(colNumber).letter;
      return sameCol && m[1] === letter && Number(m[4]) > Number(m[2]);
    });
  } catch { return false; }
}
