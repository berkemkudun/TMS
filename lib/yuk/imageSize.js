// PNG / JPEG / GIF / WEBP başlıklarından görsel boyutunu okur (bağımlılıksız).

export function imageSize(buf) {
  if (!buf || buf.length < 16) return null;
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);

  // PNG: \x89PNG\r\n\x1a\n + IHDR
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), ext: 'png' };
  }
  // GIF87a / GIF89a
  if (b.length > 10 && b.toString('ascii', 0, 3) === 'GIF') {
    return { width: b.readUInt16LE(6), height: b.readUInt16LE(8), ext: 'gif' };
  }
  // WEBP (RIFF....WEBP)
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const fmt = b.toString('ascii', 12, 16);
    if (fmt === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, ext: 'png' };
    if (fmt === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, ext: 'png' };
    }
    if (fmt === 'VP8X') {
      return {
        width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)),
        height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)),
        ext: 'png',
      };
    }
  }
  // JPEG: SOI + segment taraması
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      // SOF0-SOF3, SOF5-SOF7, SOF9-SOF11, SOF13-SOF15 boyut taşır
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5), ext: 'jpeg' };
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = b.readUInt16BE(i + 2);
      if (len < 2) break;
      i += 2 + len;
    }
    return { width: 0, height: 0, ext: 'jpeg' };
  }
  return null;
}

/** MIME / dosya adından ExcelJS uzantısı. */
export function extFromMime(mime = '', url = '') {
  const m = String(mime).toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpeg';
  if (m.includes('gif')) return 'gif';
  const u = String(url).toLowerCase();
  if (u.endsWith('.png')) return 'png';
  if (u.endsWith('.gif')) return 'gif';
  if (u.endsWith('.jpg') || u.endsWith('.jpeg')) return 'jpeg';
  return 'png';
}
