// Excel dışa aktarım rotalarının ortak yardımcıları (sunucu tarafı).

import { extFromMime } from './imageSize';

/** Tek bir fotoğraf için üst sınır. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Bütün fotoğraflar için toplam bütçe — dosyanın aşırı büyümesini engeller. */
export const PHOTO_BUDGET_BYTES = 24 * 1024 * 1024;

/**
 * Cihaz fotoğraflarını indirir (aynı URL bir kez).
 * Bütçe aşılırsa kalan fotoğraflar atlanır ve sayısı bildirilir.
 */
export async function fetchPhotos(urls) {
  const map = new Map();
  const skipped = [];
  let used = 0;

  const uniq = [...new Set((urls || []).filter(Boolean))];
  const results = await Promise.all(uniq.map(async (url) => {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return { url, error: true };
      const len = Number(res.headers.get('content-length') || 0);
      if (len > MAX_PHOTO_BYTES) return { url, error: true };
      const ab = await res.arrayBuffer();
      if (ab.byteLength > MAX_PHOTO_BYTES) return { url, error: true };
      return {
        url,
        buffer: Buffer.from(ab),
        ext: extFromMime(res.headers.get('content-type') || '', url),
      };
    } catch {
      return { url, error: true };   // ulaşılamayan fotoğraf satırı boş bırakır
    }
  }));

  for (const x of results) {
    if (x.error || !x.buffer) { skipped.push(x.url); continue; }
    if (used + x.buffer.length > PHOTO_BUDGET_BYTES) { skipped.push(x.url); continue; }
    used += x.buffer.length;
    map.set(x.url, { buffer: x.buffer, ext: x.ext });
  }
  return { map, skipped: skipped.length, bytes: used };
}

/** Dosya adı için Türkçe karakterleri sadeleştirir. */
export const slug = (s) =>
  String(s || 'proje')
    .replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o').replace(/[şŞ]/g, 's').replace(/[üÜ]/g, 'u')
    .replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'proje';

/** gg.aa.yyyy damgası. */
export const stamp = () =>
  new Date().toISOString().slice(0, 10).split('-').reverse().join('.');
