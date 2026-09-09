// TEKLİF FORMU üreticisi — TMS'in standart teklif Excel'ini oluşturur.
// Sadece sunucu tarafında çalışır (exceljs).

import ExcelJS from 'exceljs';
import { imageSize } from './imageSize';
import { computeQuote, currencySymbol, num } from './model';

const EMU_PER_PX = 9525;
const colWidthToPx = (w) => Math.round((w || 8.43) * 7 + 5);
const rowHeightToPx = (h) => Math.round((h || 15) * (96 / 72));

/* Renkler — teklif formunun kurumsal paleti */
const NAVY = 'FF1F4E78';
const BAND = 'FF2E75B6';
const GRP = 'FFD9E2F3';
const SUB = 'FFBDD7EE';
const HEAD = 'FF1F4E78';
const LINE = 'FFDCE6F1';
const TOTAL = 'FF1F4E78';

const THIN = { style: 'thin', color: { argb: 'FF9DB7D5' } };
const MED = { style: 'medium', color: { argb: 'FF1F4E78' } };
const box = (b = THIN) => ({ top: b, left: b, bottom: b, right: b });

/** Para birimi için Excel muhasebe biçimi. */
export function moneyFormat(code = 'EUR') {
  const tag = {
    EUR: '[$€-2]', USD: '[$$-409]', TRY: '[$₺-41F]', GBP: '[$£-809]',
  }[code] || `"${currencySymbol(code)}"`;
  return `_-${tag}\\ * #,##0.00_-;\\-${tag}\\ * #,##0.00_-;_-${tag}\\ * "-"??_-;_-@_-`;
}

/** Teklif formunun varsayılan sütun düzeni (kaynak dosyalardan çıkarıldı). */
export function quoteSpec() {
  return {
    version: 1,
    kind: 'teklif',
    name: 'TMS Standart Teklif Formu',
    sheetName: 'TEKLİF',
    columns: [
      { index: 0, header: '',            role: 'none',        width: 3.3 },
      { index: 1, header: 'MODEL',       role: 'model',       width: 25.7 },
      { index: 2, header: 'BRAND',       role: 'brand',       width: 23.6 },
      { index: 3, header: 'DESCRIPTION', role: 'name',        width: 48.7 },
      { index: 4, header: 'IMAGE',       role: 'photo',       width: 30 },
      { index: 5, header: 'TYPE',        role: 'category',    width: 30 },
      { index: 6, header: 'QTY.',        role: 'qty',         width: 8.5 },
      { index: 7, header: 'PRICE',       role: 'price',       width: 20 },
      { index: 8, header: 'TOTAL PRICE', role: 'total_price', width: 26.1 },
    ],
    options: {
      title: 'TEKLİF FORMU',
      detailsBand: 'PROJECT DETAILS',
      subtotalLabel: 'ARA TOPLAM',
      totalLabel: 'PROJE GENEL TOPLAMI KDV HARİÇ',
      vatLabel: 'KDV',
      grandLabel: 'GENEL TOPLAM (KDV DAHİL)',
      recap: true,            // sondaki mahal→ara toplam özeti
      showInternal: false,    // maliyet / kârlılık bloğu
      bodyRowHeight: 78,
      photoPaddingPx: 5,
      photoMaxPx: 600,
    },
  };
}

const colOf = (spec, role) => (spec.columns || []).find((c) => c.role === role) || null;

/**
 * Teklif formunu üretir.
 * @param {object} p
 * @param {object} p.project  proje kaydı (teklif alanlarıyla)
 * @param {object} p.company  firma künyesi { title, branches:[{name,address,phone}] }
 * @param {array}  p.rooms
 * @param {array}  p.items
 * @param {object} p.spec     sütun düzeni (yoksa varsayılan)
 * @param {Map}    p.photos   url -> { buffer, ext }
 * @returns {Promise<ExcelJS.Workbook>}
 */
export async function buildQuoteWorkbook({ project, company, rooms, items, spec, photos }) {
  const S = spec && spec.columns?.length ? spec : quoteSpec();
  const O = { ...quoteSpec().options, ...(S.options || {}) };
  const cols = S.columns;
  const nCols = cols.length;
  const first = 1;              // A sütunu boşluk payı
  const last = nCols;           // son sütun (1 tabanlı)

  const currency = project?.currency || 'EUR';
  const q = computeQuote(rooms, items, {
    markup: project?.markup, vatRate: project?.vat_rate,
    currency, fxRate: project?.fx_rate,
  });
  const MF = moneyFormat(currency);

  const wb = new ExcelJS.Workbook();
  wb.creator = company?.title || 'TMS Teknoloji Yönetim Sistemleri';
  wb.created = new Date();

  const ws = wb.addWorksheet((S.sheetName || 'TEKLİF').slice(0, 31), {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      paperSize: 9, margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 },
    },
  });
  cols.forEach((c, i) => { if (c.width) ws.getColumn(i + 1).width = c.width; });

  const setCell = (cell, value, style = {}) => {
    if (value !== undefined) cell.value = value;
    if (style.font) cell.font = style.font;
    if (style.fill) cell.fill = style.fill;
    if (style.alignment) cell.alignment = style.alignment;
    if (style.border) cell.border = style.border;
    if (style.numFmt) cell.numFmt = style.numFmt;
    return cell;
  };
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

  /* ── Başlık bloğu ────────────────────────────────────────── */
  let r = 2;
  const titleRow = r;
  // Sol: müşteri adı · Sağ: TEKLİF FORMU
  const midCol = Math.max(2, Math.floor(nCols / 2));
  ws.mergeCells(titleRow, 2, titleRow + 3, midCol);
  ws.mergeCells(titleRow, midCol + 1, titleRow + 3, last);
  setCell(ws.getCell(titleRow, 2), (project?.customer_title || project?.client || '').toLocaleUpperCase('tr-TR'), {
    font: { name: 'Arial', size: 24, bold: true, color: { argb: NAVY } },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  setCell(ws.getCell(titleRow, midCol + 1), O.title, {
    font: { name: 'Arial', size: 24, bold: true, color: { argb: NAVY } },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });
  for (let i = 0; i < 4; i++) ws.getRow(titleRow + i).height = 22;
  r = titleRow + 5;   // 7

  // Sol: firma şubeleri · Sağ: proje künyesi
  const infoTop = r;
  const branches = Array.isArray(company?.branches) ? company.branches : [];
  const branchText = branches.length
    ? branches.map((b) => [b.name, b.address, b.phone ? `Tel: ${b.phone}` : ''].filter(Boolean).join('\n')).join('\n\n')
    : (company?.title || '');
  const fields = [
    ['Proje Adı:', project?.name || ''],
    ['Proje Adresi:', project?.project_address || project?.boat || ''],
    ['Proje Açıklaması:', project?.description || ''],
    ['Tarih:', project?.quote_date
      ? new Date(project.quote_date).toLocaleDateString('tr-TR')
      : new Date().toLocaleDateString('tr-TR')],
  ];
  if (project?.quote_no) fields.push(['Teklif No:', project.quote_no]);

  // Her alan iki satır kaplar; şube bloğu bu yüksekliğin tamamına yayılır.
  const infoBottom = infoTop + (fields.length - 1) * 2;
  ws.mergeCells(infoTop, 2, infoBottom, midCol);
  setCell(ws.getCell(infoTop, 2), branchText, {
    font: { name: 'Calibri', size: 10 },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
  });

  const labelCol = midCol + 1;
  fields.forEach(([k, v], i) => {
    const rowIdx = infoTop + i * 2;
    setCell(ws.getCell(rowIdx, labelCol), k, {
      font: { name: 'Calibri', size: 11, bold: true },
      alignment: { horizontal: 'right', vertical: 'middle' },
    });
    if (labelCol + 1 <= last) {
      ws.mergeCells(rowIdx, labelCol + 1, rowIdx, last);
      setCell(ws.getCell(rowIdx, labelCol + 1), v, {
        font: { name: 'Calibri', size: 12 },
        alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      });
    }
  });
  r = infoBottom + 2;

  /* ── PROJECT DETAILS bandı ───────────────────────────────── */
  ws.mergeCells(r, 2, r, last);
  setCell(ws.getCell(r, 2), O.detailsBand, {
    font: { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: fill(BAND),
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: box(MED),
  });
  ws.getRow(r).height = 26;
  r++;

  /* ── Tablo başlığı ───────────────────────────────────────── */
  const headerRowIdx = r;
  for (let c = 2; c <= last; c++) {
    setCell(ws.getCell(r, c), cols[c - 1]?.header || '', {
      font: { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } },
      fill: fill(HEAD),
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      border: box(MED),
    });
  }
  ws.getRow(r).height = 28;
  r++;

  /* ── Mahal grupları ──────────────────────────────────────── */
  const photoCol = colOf(S, 'photo');
  const qtyCol = colOf(S, 'qty');
  const priceCol = colOf(S, 'price');
  const totalCol = colOf(S, 'total_price');
  const imageJobs = [];
  const recap = [];

  const bodyStyle = (opts = {}) => ({
    font: { name: 'Calibri', size: 10, bold: !!opts.bold },
    alignment: {
      horizontal: opts.horizontal || 'left',
      vertical: 'middle',
      wrapText: opts.wrap !== false,
    },
    border: box(),
  });

  for (const g of q.groups) {
    // Grup bandı
    ws.mergeCells(r, 2, r, last);
    setCell(ws.getCell(r, 2), g.room.name, {
      font: { name: 'Calibri', size: 12, bold: true, color: { argb: NAVY } },
      fill: fill(GRP),
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      border: box(),
    });
    ws.getRow(r).height = 22;
    r++;

    const groupFirst = r;
    for (const l of g.lines) {
      for (let c = 2; c <= last; c++) {
        const col = cols[c - 1];
        const cell = ws.getCell(r, c);
        let v;
        switch (col?.role) {
          case 'model':    v = l.snap.model || (l.is_service ? '' : ''); break;
          case 'brand':    v = l.snap.brand || ''; break;
          case 'name':     v = l.snap.name || ''; break;
          case 'category': v = l.snap.category || ''; break;
          case 'qty':      v = l.qty; break;
          case 'price':    v = l.unitPrice === null ? '' : l.unitPrice; break;
          case 'total_price': v = null; break;   // formül aşağıda
          default:         v = '';
        }
        const centered = ['qty', 'category', 'brand', 'model'].includes(col?.role);
        setCell(cell, v === '' ? undefined : v, bodyStyle({
          horizontal: centered ? 'center' : (col?.role === 'price' ? 'right' : 'left'),
        }));
        if (col?.role === 'price' || col?.role === 'total_price') cell.numFmt = MF;
        if (col?.role === 'qty') cell.numFmt = '0';
      }
      // Satır toplamı canlı formülle: adet × birim fiyat
      if (totalCol && qtyCol && priceCol) {
        const qL = ws.getColumn(qtyCol.index + 1).letter;
        const pL = ws.getColumn(priceCol.index + 1).letter;
        ws.getCell(r, totalCol.index + 1).value = { formula: `${qL}${r}*${pL}${r}` };
      } else if (totalCol) {
        ws.getCell(r, totalCol.index + 1).value = l.lineTotal ?? '';
      }
      if (photoCol && l.snap.photo_url && photos?.has(l.snap.photo_url)) {
        imageJobs.push({ row: r, url: l.snap.photo_url });
      }
      ws.getRow(r).height = O.bodyRowHeight;
      r++;
    }
    const groupLast = r - 1;

    // ARA TOPLAM
    const subCol = totalCol ? totalCol.index + 1 : last;
    for (let c = 2; c <= last; c++) {
      setCell(ws.getCell(r, c), undefined, {
        fill: fill(SUB), border: box(),
        font: { name: 'Calibri', size: 11, bold: true, color: { argb: NAVY } },
        alignment: { horizontal: 'right', vertical: 'middle' },
      });
    }
    if (subCol - 1 >= 2) {
      ws.mergeCells(r, 2, r, subCol - 1);
      ws.getCell(r, 2).value = O.subtotalLabel;
      ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };
    }
    const tL = ws.getColumn(subCol).letter;
    const sub = ws.getCell(r, subCol);
    sub.value = groupLast >= groupFirst ? { formula: `SUM(${tL}${groupFirst}:${tL}${groupLast})` } : 0;
    sub.numFmt = MF;
    ws.getRow(r).height = 22;
    recap.push({ name: g.room.name, row: r, col: subCol, total: g.total });
    r++;
  }

  /* ── Genel toplam ────────────────────────────────────────── */
  const totalColIdx = totalCol ? totalCol.index + 1 : last;
  const tLetter = ws.getColumn(totalColIdx).letter;

  const totalRow = (label, value, opts = {}) => {
    for (let c = 2; c <= last; c++) {
      setCell(ws.getCell(r, c), undefined, {
        fill: fill(opts.fill || TOTAL), border: box(MED),
        font: { name: 'Calibri', size: opts.size || 12, bold: true, color: { argb: opts.color || 'FFFFFFFF' } },
        alignment: { horizontal: 'right', vertical: 'middle' },
      });
    }
    if (totalColIdx - 1 >= 2) {
      ws.mergeCells(r, 2, r, totalColIdx - 1);
      ws.getCell(r, 2).value = label;
      ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };
    }
    const cell = ws.getCell(r, totalColIdx);
    cell.value = value;
    cell.numFmt = MF;
    ws.getRow(r).height = 26;
    r++;
    return r - 1;
  };

  r++;   // boşluk

  /* ── Mahal özeti (recap) ─────────────────────────────────── */
  if (O.recap !== false && recap.length) {
    ws.mergeCells(r, 2, r, last);
    setCell(ws.getCell(r, 2), 'MAHAL BAZLI ÖZET', {
      font: { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } },
      fill: fill(BAND), alignment: { horizontal: 'center', vertical: 'middle' }, border: box(MED),
    });
    ws.getRow(r).height = 24;
    r++;
    for (const g of recap) {
      for (let c = 2; c <= last; c++) {
        setCell(ws.getCell(r, c), undefined, {
          fill: fill(LINE), border: box(),
          font: { name: 'Calibri', size: 11 },
          alignment: { horizontal: 'right', vertical: 'middle' },
        });
      }
      if (totalColIdx - 1 >= 2) {
        ws.mergeCells(r, 2, r, totalColIdx - 1);
        setCell(ws.getCell(r, 2), g.name, {
          font: { name: 'Calibri', size: 11, bold: true },
          alignment: { horizontal: 'right', vertical: 'middle', wrapText: true },
        });
      }
      const cell = ws.getCell(r, totalColIdx);
      // Ara toplam hücresine canlı bağ
      cell.value = { formula: `${ws.getColumn(g.col).letter}${g.row}` };
      cell.numFmt = MF;
      ws.getRow(r).height = 20;
      r++;
    }
  }

  const subtotalCells = recap.map((g) => `${ws.getColumn(g.col).letter}${g.row}`);
  const subtotalFormula = subtotalCells.length ? subtotalCells.join('+') : '0';
  const grandRow = totalRow(O.totalLabel + ' :', { formula: subtotalFormula }, { size: 13 });

  let vatRow = null, grandTotalRow = null;
  const vatRate = num(project?.vat_rate);
  if (vatRate) {
    vatRow = totalRow(`${O.vatLabel} (%${Math.round(vatRate * 100)}) :`,
      { formula: `${tLetter}${grandRow}*${vatRate}` }, { fill: 'FF2E75B6', size: 12 });
    grandTotalRow = totalRow(O.grandLabel + ' :',
      { formula: `${tLetter}${grandRow}+${tLetter}${vatRow}` }, { size: 13 });
  }

  /* ── Ödeme koşulları / notlar ────────────────────────────── */
  if (project?.payment_terms || project?.quote_notes) {
    r++;
    const text = [project?.payment_terms, project?.quote_notes].filter(Boolean).join('\n\n');
    const lines = text.split('\n').length;
    ws.mergeCells(r, 2, r, last);
    setCell(ws.getCell(r, 2), text, {
      font: { name: 'Calibri', size: 11 },
      alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
      border: box(),
      fill: fill('FFF7F9FC'),
    });
    ws.getRow(r).height = Math.max(40, lines * 15);
    r++;
  }

  /* ── Fotoğraflar ─────────────────────────────────────────── */
  if (photoCol && imageJobs.length) {
    const cellW = colWidthToPx(cols[photoCol.index]?.width);
    const cellH = rowHeightToPx(O.bodyRowHeight);
    const pad = O.photoPaddingPx ?? 5;
    const cap = O.photoMaxPx || 600;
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
      ws.addImage(imgId, {
        tl: {
          nativeCol: photoCol.index, nativeColOff: Math.max(0, Math.round((cellW - w) / 2)) * EMU_PER_PX,
          nativeRow: job.row - 1, nativeRowOff: Math.max(0, Math.round((cellH - h) / 2)) * EMU_PER_PX,
        },
        ext: { width: w, height: h },
        editAs: 'oneCell',
      });
    }
  }

  ws.views = [{ state: 'frozen', ySplit: headerRowIdx, showGridLines: false }];
  ws.pageSetup.printTitlesRow = `${headerRowIdx}:${headerRowIdx}`;

  /* ── İç kullanım: maliyet & kârlılık sayfası ─────────────── */
  if (O.showInternal) addInternalSheet(wb, project, q, MF);

  return wb;
}

/** Yalnızca iç kullanım için maliyet/kârlılık dökümü. */
function addInternalSheet(wb, project, q, MF) {
  const ws = wb.addWorksheet('MALİYET & KÂRLILIK', { views: [{ showGridLines: false }] });
  const H = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  const HF = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
  const B = box();

  ws.getCell('A1').value = `${project?.name || 'Proje'} — İç Maliyet Dökümü`;
  ws.getCell('A1').font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF1F4E78' } };
  ws.mergeCells('A1:H1');
  ws.getCell('A2').value = 'Bu sayfa yalnızca iç kullanım içindir; müşteriye gönderilmeden önce silin.';
  ws.getCell('A2').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FFC00000' } };
  ws.mergeCells('A2:H2');

  const heads = ['MAHAL', 'MARKA', 'MODEL', 'ADET', 'BİRİM SATIŞ', 'BİRİM MALİYET', 'SATIR SATIŞ', 'SATIR MALİYET'];
  const widths = [34, 22, 22, 8, 16, 16, 16, 16];
  heads.forEach((h, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = h; c.font = H; c.fill = HF; c.border = B;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getColumn(i + 1).width = widths[i];
  });
  ws.getRow(4).height = 26;

  let r = 5;
  const start = r;
  for (const g of q.groups) {
    for (const l of g.lines) {
      const vals = [g.room.name, l.snap.brand || '', l.snap.model || '', l.qty,
        l.unitPrice, l.unitCost, l.lineTotal, l.costTotal];
      vals.forEach((v, i) => {
        const c = ws.getCell(r, i + 1);
        c.value = v === null || v === undefined ? '' : v;
        c.border = B;
        c.alignment = { vertical: 'middle', horizontal: i >= 3 ? 'right' : 'left', wrapText: true };
        if (i >= 4) c.numFmt = MF;
        if (i === 3) c.numFmt = '0';
      });
      r++;
    }
  }
  const end = r - 1;

  const rows = [
    ['SATIŞ TOPLAMI (KDV hariç)', end >= start ? { formula: `SUM(G${start}:G${end})` } : 0, MF],
    ['MALİYET TOPLAMI', end >= start ? { formula: `SUM(H${start}:H${end})` } : 0, MF],
    ['KÂR', { formula: `B${r + 1}-B${r + 2}` }, MF],
    ['KÂRLILIK', { formula: `IF(B${r + 1}=0,0,B${r + 3}/B${r + 1})` }, '0.0%'],
  ];
  r++;
  rows.forEach(([k, v, fmt], i) => {
    const kc = ws.getCell(r + i, 1), vc = ws.getCell(r + i, 2);
    kc.value = k; kc.font = { name: 'Calibri', size: 11, bold: true };
    kc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E2F3' } };
    kc.border = B;
    vc.value = v; vc.numFmt = fmt; vc.border = B;
    vc.font = { name: 'Calibri', size: 11, bold: true };
    vc.alignment = { horizontal: 'right' };
  });

  if (project?.fx_rate) {
    const fr = r + rows.length + 1;
    ws.getCell(fr, 1).value = `Kur (1 ${project.currency || 'EUR'} = ? ₺)`;
    ws.getCell(fr, 1).font = { name: 'Calibri', size: 11, bold: true };
    ws.getCell(fr, 2).value = Number(project.fx_rate);
    ws.getCell(fr + 1, 1).value = 'SATIŞ TOPLAMI (₺)';
    ws.getCell(fr + 1, 1).font = { name: 'Calibri', size: 11, bold: true };
    ws.getCell(fr + 1, 2).value = { formula: `B${r}*B${fr}` };
    ws.getCell(fr + 1, 2).numFmt = '_-[$₺-41F]\\ * #,##0.00_-;\\-[$₺-41F]\\ * #,##0.00_-';
  }
}
