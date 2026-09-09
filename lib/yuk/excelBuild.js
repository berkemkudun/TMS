// Şablon tarifine (spec) göre proje yük listesi Excel dosyasını üretir.
// Sadece sunucu tarafında çalışır (exceljs).

import ExcelJS from 'exceljs';
import { defaultSpec, colByRole } from './excelSpec';
import { imageSize } from './imageSize';
import {
  computeProject, dimensionsText, supplyText, loadText,
  devicePowerW, deviceCurrentA, isPassive, num,
} from './model';

/* Excel ölçü dönüşümleri (Calibri 11 varsayımı) */
const colWidthToPx = (w) => Math.round((w || 8.43) * 7 + 5);
const rowHeightToPx = (h) => Math.round((h || 15) * (96 / 72));
const EMU_PER_PX = 9525;

const clone = (o) => (o ? JSON.parse(JSON.stringify(o)) : undefined);

/** Hücreye stil + dolgu uygular. */
function styleCell(cell, base, fill) {
  const st = clone(base) || {};
  if (st.font) cell.font = st.font;
  if (st.alignment) cell.alignment = st.alignment;
  if (st.border) cell.border = st.border;
  if (st.numFmt) cell.numFmt = st.numFmt;
  if (fill) cell.fill = clone(fill);
}

/** Bir satırdaki sütunun dolgusunu belirler. */
function fillFor(col, spec, groupIndex) {
  if (col.fillMode === 'none') return null;
  if (col.fillMode === 'fixed') return col.fixedFill || null;
  const fills = spec.groupFills || [];
  if (!fills.length) return null;
  return fills[groupIndex % fills.length];
}

/** Başlık metnindeki yer tutucuları doldurur. */
function renderTitle(tpl, project) {
  const d = new Date();
  const map = {
    '{PROJE}': project?.name || '',
    '{MUSTERI}': project?.client || '',
    '{TEKNE}': project?.boat || '',
    '{KOD}': project?.project_code || '',
    '{TARIH}': d.toLocaleDateString('tr-TR'),
  };
  let out = String(tpl || '{PROJE}');
  for (const [k, v] of Object.entries(map)) out = out.split(k).join(v);
  return out.trim();
}

/** Satır için rol → hücre değeri. */
function valueForRole(role, ctx) {
  const { snap, qty, roomName, index, note } = ctx;
  switch (role) {
    case 'location':   return roomName || '';
    case 'brand':      return snap.brand || '';
    case 'model':      return snap.model || '';
    case 'name':       return snap.name || '';
    case 'category':   return snap.category || '';
    case 'qty':        return qty;
    case 'dimensions': return dimensionsText(snap);
    case 'supply':     return supplyText(snap);
    case 'load':       return loadText(snap);
    case 'power_w':    return isPassive(snap) ? 0 : (devicePowerW(snap) ?? '');
    case 'current_a':  return isPassive(snap) ? 0 : (deviceCurrentA(snap) ?? '');
    case 'note':       return note || '';
    case 'index':      return index;
    default:           return '';
  }
}

/**
 * Yük listesi Excel'ini üretir.
 * @param {object}  p
 * @param {object}  p.project  proje kaydı
 * @param {array}   p.rooms    mahaller
 * @param {array}   p.items    satırlar (snapshot içerir)
 * @param {object}  p.spec     şablon tarifi (yoksa varsayılan)
 * @param {Map}     p.photos   url -> { buffer, ext }
 * @returns {Promise<ExcelJS.Workbook>} kaydedilmeye hazır çalışma kitabı
 */
export async function buildWorkbook({ project, rooms, items, spec, photos }) {
  const S = spec && spec.columns?.length ? spec : defaultSpec();
  const opts = { ...defaultSpec().options, ...(S.options || {}) };
  const cols = S.columns;
  const { byRoom, byDevice, totals } = computeProject(rooms, items);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'TMS Teknoloji Yönetim Sistemleri';
  wb.created = new Date();

  const sheetName = (project?.sheet_title || S.sheetName || 'PRODUCT DETAIL').slice(0, 31);
  const ws = wb.addWorksheet(sheetName, {
    views: [{
      showGridLines: opts.showGridLines !== false ? true : false,
      state: 'normal',
    }],
    pageSetup: {
      orientation: opts.orientation || 'landscape',
      fitToPage: !!opts.fitToWidth,
      fitToWidth: opts.fitToWidth ? 1 : 0,
      fitToHeight: 0,
      paperSize: 9,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  // Sütun genişlikleri
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.width) col.width = c.width;
  });

  let r = 1;

  /* ── Başlık (kapak) satırı ── */
  if (S.titleRow) {
    const row = ws.getRow(r);
    row.getCell(1).value = renderTitle(S.titleRow.template || '{PROJE}', project);
    styleCell(row.getCell(1), S.titleRow.style, S.titleRow.style?.fill);
    for (let c = 2; c <= cols.length; c++) styleCell(row.getCell(c), S.titleRow.style, S.titleRow.style?.fill);
    ws.mergeCells(r, 1, r, cols.length);
    if (S.titleRow.height) row.height = S.titleRow.height;
    r++;
  }

  /* ── Başlık satırı ── */
  const headerRowIdx = r;
  const hrow = ws.getRow(r);
  cols.forEach((c, i) => {
    const cell = hrow.getCell(i + 1);
    cell.value = c.header || '';
    styleCell(cell, c.headerStyle, c.headerStyle?.fill);
  });
  if (S.headerRowHeight) hrow.height = S.headerRowHeight;
  r++;

  /* ── Gövde ── */
  const firstBodyRow = r;
  const photoCol = colByRole(S, 'photo');
  const imageJobs = [];
  const locationCol = colByRole(S, 'location');
  const mergeSpans = [];
  let index = 0;

  byRoom.forEach((group, gi) => {
    if (!group.lines.length) return;
    const startRow = r;
    for (const line of group.lines) {
      index++;
      const row = ws.getRow(r);
      const ctx = {
        snap: line.snap, qty: line.qty, roomName: group.room.name,
        index, note: line.note,
      };
      cols.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        const fill = fillFor(c, S, gi);
        if (c.role !== 'photo') {
          const v = valueForRole(c.role, ctx);
          if (v !== '' && v !== null && v !== undefined) cell.value = v;
        }
        styleCell(cell, c.bodyStyle, fill);
      });
      if (S.bodyRowHeight) row.height = S.bodyRowHeight;

      if (photoCol && line.snap.photo_url && photos?.has(line.snap.photo_url)) {
        imageJobs.push({ row: r, url: line.snap.photo_url });
      }
      r++;
    }
    if (opts.mergeLocation && locationCol && r - startRow > 1) {
      mergeSpans.push([startRow, locationCol.index + 1, r - 1, locationCol.index + 1]);
    }
  });

  const lastBodyRow = r - 1;

  // Aynı mahalin hücrelerini dikey birleştir (şablonda böyleyse)
  for (const [r1, c1, r2, c2] of mergeSpans) {
    try { ws.mergeCells(r1, c1, r2, c2); } catch { /* çakışmayı yok say */ }
  }

  /* ── Fotoğraflar ── */
  if (photoCol && imageJobs.length) {
    const cellW = colWidthToPx(cols[photoCol.index]?.width);
    const cellH = rowHeightToPx(S.bodyRowHeight);
    const pad = opts.photoPaddingPx ?? 6;
    const cap = opts.photoMaxPx || 600;
    const maxW = Math.min(cap, Math.max(24, cellW - pad * 2));
    const maxH = Math.min(cap, Math.max(24, cellH - pad * 2));

    const idCache = new Map();
    for (const job of imageJobs) {
      const ph = photos.get(job.url);
      if (!ph?.buffer?.length) continue;
      let imgId = idCache.get(job.url);
      if (imgId === undefined) {
        imgId = wb.addImage({ buffer: ph.buffer, extension: ph.ext || 'png' });
        idCache.set(job.url, imgId);
      }
      const dim = imageSize(ph.buffer);
      let w = maxW, h = maxH;
      if (dim?.width && dim?.height) {
        const scale = Math.min(maxW / dim.width, maxH / dim.height, 1.6);
        w = Math.max(16, Math.round(dim.width * scale));
        h = Math.max(16, Math.round(dim.height * scale));
      }
      // Hücre içinde ortala. Kesirli satır/sütun değerleri exceljs'te farklı bir
      // ölçekle yorumlandığı için kaydırmayı doğrudan EMU cinsinden veriyoruz.
      const offX = Math.max(0, Math.round((cellW - w) / 2)) * EMU_PER_PX;
      const offY = Math.max(0, Math.round((cellH - h) / 2)) * EMU_PER_PX;
      ws.addImage(imgId, {
        tl: {
          nativeCol: photoCol.index, nativeColOff: offX,
          nativeRow: job.row - 1, nativeRowOff: offY,
        },
        ext: { width: w, height: h },
        editAs: 'oneCell',
      });
    }
  }

  /* ── Toplam satırı (canlı formüllerle) ── */
  if (opts.totalsRow !== false && lastBodyRow >= firstBodyRow) {
    const trow = ws.getRow(r);
    const totalFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    const totalStyle = {
      font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      border: {
        top: { style: 'medium' }, left: { style: 'thin' },
        bottom: { style: 'medium' }, right: { style: 'thin' },
      },
    };
    cols.forEach((c, i) => styleCell(trow.getCell(i + 1), totalStyle, totalFill));

    const first = cols[0];
    trow.getCell(1).value = 'TOPLAM';
    if (first?.role === 'location' && cols.length > 1) {
      trow.getCell(1).value = `TOPLAM — ${byRoom.filter((g) => g.lines.length).length} mahal`;
    }

    const qtyCol = colByRole(S, 'qty');
    if (qtyCol) {
      const L = ws.getColumn(qtyCol.index + 1).letter;
      trow.getCell(qtyCol.index + 1).value = { formula: `SUM(${L}${firstBodyRow}:${L}${lastBodyRow})` };
    }
    for (const role of ['power_w', 'current_a', 'total_power', 'total_current']) {
      const c = colByRole(S, role);
      if (!c) continue;
      const L = ws.getColumn(c.index + 1).letter;
      trow.getCell(c.index + 1).value = { formula: `SUM(${L}${firstBodyRow}:${L}${lastBodyRow})` };
    }
    const loadCol = colByRole(S, 'load');
    if (loadCol && !colByRole(S, 'total_power') && (totals.watt > 0 || totals.amp > 0)) {
      const w = totals.watt >= 1000
        ? `${(totals.watt / 1000).toFixed(2)} kW`
        : `${Math.round(totals.watt)} W`;
      trow.getCell(loadCol.index + 1).value = `${w} / ${totals.amp.toFixed(2)} A`;
    }
    const dimCol = colByRole(S, 'dimensions');
    if (dimCol) {
      trow.getCell(dimCol.index + 1).value = `${totals.qty} adet · ${totals.distinct} farklı cihaz`;
    }
    trow.height = 26;
    r++;
  }

  /* ── Dondurma & filtre ── */
  if (opts.freezeHeader !== false) {
    ws.views = [{
      state: 'frozen',
      xSplit: 0,
      ySplit: headerRowIdx,
      showGridLines: opts.showGridLines !== false,
    }];
  }
  if (opts.autoFilter && lastBodyRow >= firstBodyRow) {
    ws.autoFilter = {
      from: { row: headerRowIdx, column: 1 },
      to: { row: lastBodyRow, column: cols.length },
    };
  }
  ws.pageSetup.printTitlesRow = `${headerRowIdx}:${headerRowIdx}`;

  /* ── Ek özet sayfaları ── */
  if (opts.extraSheets !== false) {
    addSummarySheet(wb, project, byRoom, byDevice, totals);
  }

  return wb;
}

/** Çalışma kitabını tek parça Buffer'a yazar (akış gerekmeyen yerlerde). */
export async function workbookToBuffer(wb) {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* ───────────────── Özet sayfası ───────────────── */

const H_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
const H_FONT = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
const THIN = {
  top: { style: 'thin' }, left: { style: 'thin' },
  bottom: { style: 'thin' }, right: { style: 'thin' },
};

function headerRow(ws, rowIdx, headers, widths) {
  const row = ws.getRow(rowIdx);
  headers.forEach((h, i) => {
    const c = row.getCell(i + 1);
    c.value = h;
    c.font = H_FONT;
    c.fill = H_FILL;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = THIN;
    if (widths?.[i]) ws.getColumn(i + 1).width = widths[i];
  });
  row.height = 28;
}

function addSummarySheet(wb, project, byRoom, byDevice, totals) {
  /* Mahal özeti */
  const ws = wb.addWorksheet('MAHAL ÖZETİ', { views: [{ showGridLines: false }] });
  ws.getCell('A1').value = `${project?.name || 'Proje'} — Mahal Bazlı Özet`;
  ws.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1F4E78' } };
  ws.mergeCells('A1:E1');
  ws.getRow(1).height = 26;

  headerRow(ws, 3, ['MAHAL', 'CİHAZ ÇEŞİDİ', 'TOPLAM ADET', 'TOPLAM GÜÇ (W)', 'TOPLAM AKIM (A)'],
    [38, 16, 16, 18, 18]);

  let r = 4;
  const first = r;
  for (const g of byRoom) {
    if (!g.lines.length) continue;
    const row = ws.getRow(r);
    row.getCell(1).value = g.room.name;
    row.getCell(2).value = g.lines.length;
    row.getCell(3).value = g.qty;
    row.getCell(4).value = Math.round(g.watt * 100) / 100;
    row.getCell(5).value = Math.round(g.amp * 100) / 100;
    for (let c = 1; c <= 5; c++) {
      row.getCell(c).border = THIN;
      row.getCell(c).alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center', wrapText: true };
    }
    row.getCell(4).numFmt = '#,##0.00';
    row.getCell(5).numFmt = '#,##0.00';
    r++;
  }
  if (r > first) {
    const t = ws.getRow(r);
    t.getCell(1).value = 'GENEL TOPLAM';
    for (const [c, L] of [[2, 'B'], [3, 'C'], [4, 'D'], [5, 'E']]) {
      t.getCell(c).value = { formula: `SUM(${L}${first}:${L}${r - 1})` };
    }
    for (let c = 1; c <= 5; c++) {
      t.getCell(c).font = H_FONT;
      t.getCell(c).fill = H_FILL;
      t.getCell(c).border = THIN;
      t.getCell(c).alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'center' };
    }
    t.getCell(4).numFmt = '#,##0.00';
    t.getCell(5).numFmt = '#,##0.00';
  }
  ws.views = [{ state: 'frozen', ySplit: 3, showGridLines: false }];

  /* Cihaz özeti */
  const ws2 = wb.addWorksheet('CİHAZ ÖZETİ', { views: [{ showGridLines: false }] });
  ws2.getCell('A1').value = `${project?.name || 'Proje'} — Cihaz Bazlı Toplam`;
  ws2.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1F4E78' } };
  ws2.mergeCells('A1:H1');
  ws2.getRow(1).height = 26;

  headerRow(ws2, 3,
    ['MARKA', 'MODEL', 'CİHAZ', 'TİP', 'TOPLAM ADET', 'BİRİM GÜÇ (W)', 'TOPLAM GÜÇ (W)', 'MAHALLER'],
    [22, 22, 42, 20, 14, 16, 16, 52]);

  let r2 = 4;
  const first2 = r2;
  for (const d of byDevice) {
    const s = d.snap;
    const row = ws2.getRow(r2);
    row.getCell(1).value = s.brand || '';
    row.getCell(2).value = s.model || '';
    row.getCell(3).value = s.name || '';
    row.getCell(4).value = s.category || '';
    row.getCell(5).value = d.qty;
    const unit = isPassive(s) ? 0 : (devicePowerW(s) ?? null);
    row.getCell(6).value = unit === null ? '—' : Math.round(unit * 100) / 100;
    row.getCell(7).value = { formula: `E${r2}*F${r2}` };
    row.getCell(8).value = d.rooms.map((x) => `${x.name} (${x.qty})`).join(', ');
    for (let c = 1; c <= 8; c++) {
      row.getCell(c).border = THIN;
      row.getCell(c).alignment = {
        vertical: 'middle', wrapText: true,
        horizontal: c >= 5 && c <= 7 ? 'center' : 'left',
      };
    }
    row.getCell(6).numFmt = '#,##0.00';
    row.getCell(7).numFmt = '#,##0.00';
    r2++;
  }
  if (r2 > first2) {
    const t = ws2.getRow(r2);
    t.getCell(1).value = 'GENEL TOPLAM';
    t.getCell(5).value = { formula: `SUM(E${first2}:E${r2 - 1})` };
    t.getCell(7).value = { formula: `SUM(G${first2}:G${r2 - 1})` };
    for (let c = 1; c <= 8; c++) {
      t.getCell(c).font = H_FONT;
      t.getCell(c).fill = H_FILL;
      t.getCell(c).border = THIN;
      t.getCell(c).alignment = { vertical: 'middle', horizontal: c >= 5 ? 'center' : 'left' };
    }
    t.getCell(7).numFmt = '#,##0.00';
  }
  ws2.views = [{ state: 'frozen', ySplit: 3, showGridLines: false }];

  /* Proje künyesi */
  const ws3 = wb.addWorksheet('PROJE BİLGİSİ', { views: [{ showGridLines: false }] });
  ws3.getColumn(1).width = 30;
  ws3.getColumn(2).width = 60;
  const rows = [
    ['Proje adı', project?.name || ''],
    ['Müşteri', project?.client || ''],
    ['Tekne / yapı', project?.boat || ''],
    ['Proje kodu', project?.project_code || ''],
    ['Durum', project?.status || ''],
    ['Açıklama', project?.description || ''],
    ['Mahal sayısı', totals.rooms],
    ['Satır sayısı', totals.lines],
    ['Toplam cihaz adedi', totals.qty],
    ['Farklı cihaz sayısı', totals.distinct],
    ['Toplam güç (W)', Math.round(totals.watt * 100) / 100],
    ['Toplam güç (kW)', Math.round(totals.kw * 1000) / 1000],
    ['Toplam akım (A)', Math.round(totals.amp * 100) / 100],
    ['Pasif cihaz adedi', totals.passiveQty],
    ['Yük bilgisi eksik adet', totals.unknownQty],
    ['Oluşturma tarihi', new Date().toLocaleString('tr-TR')],
  ];
  rows.forEach(([k, v], i) => {
    const row = ws3.getRow(i + 2);
    row.getCell(1).value = k;
    row.getCell(1).font = { name: 'Calibri', size: 11, bold: true };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9EAF7' } };
    row.getCell(1).border = THIN;
    row.getCell(2).value = v;
    row.getCell(2).border = THIN;
    row.getCell(2).alignment = { wrapText: true, vertical: 'middle' };
  });
}
