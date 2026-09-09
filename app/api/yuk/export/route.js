import { NextResponse } from 'next/server';
import { Readable, PassThrough } from 'stream';
import { createClient } from '@supabase/supabase-js';
import { buildWorkbook } from '../../../../lib/yuk/excelBuild';
import { defaultSpec } from '../../../../lib/yuk/excelSpec';
import { extFromMime } from '../../../../lib/yuk/imageSize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel Hobby planında üst sınır 60 sn'dir; Pro'da artırılabilir.
export const maxDuration = 60;

const db = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
);

/** Tek bir fotoğraf için üst sınır. */
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Bütün fotoğraflar için toplam bütçe — dosyanın aşırı büyümesini engeller. */
const PHOTO_BUDGET_BYTES = 24 * 1024 * 1024;

/**
 * Cihaz fotoğraflarını indirir (aynı URL bir kez).
 * Bütçe aşılırsa kalan fotoğraflar atlanır ve kullanıcı uyarılır.
 */
async function fetchPhotos(urls) {
  const map = new Map();
  const skipped = [];
  let used = 0;

  const uniq = [...new Set(urls.filter(Boolean))];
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

  for (const r of results) {
    if (r.error || !r.buffer) { skipped.push(r.url); continue; }
    if (used + r.buffer.length > PHOTO_BUDGET_BYTES) { skipped.push(r.url); continue; }
    used += r.buffer.length;
    map.set(r.url, { buffer: r.buffer, ext: r.ext });
  }
  return { map, skipped: skipped.length, bytes: used };
}

const slug = (s) =>
  String(s || 'proje')
    .replace(/[çÇ]/g, 'c').replace(/[ğĞ]/g, 'g').replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o').replace(/[şŞ]/g, 's').replace(/[üÜ]/g, 'u')
    .replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'proje';

export async function POST(req) {
  try {
    const { projectId, templateId } = await req.json();
    if (!projectId) return NextResponse.json({ error: 'Proje belirtilmedi.' }, { status: 400 });

    const sb = db();
    const [{ data: project, error: pe }, { data: rooms }, { data: items }] = await Promise.all([
      sb.from('load_projects').select('*').eq('id', projectId).single(),
      sb.from('load_project_rooms').select('*').eq('project_id', projectId).order('sort_order'),
      sb.from('load_project_items').select('*').eq('project_id', projectId).order('sort_order'),
    ]);
    if (pe || !project) {
      return NextResponse.json({ error: 'Proje bulunamadı.' }, { status: 404 });
    }
    if (!items?.length) {
      return NextResponse.json(
        { error: 'Projede hiç cihaz yok. Önce mahal ekleyip cihaz atayın.' }, { status: 400 }
      );
    }

    // Şablon: istek > projenin şablonu > varsayılan
    let spec = null;
    const tid = templateId || project.template_id;
    if (tid) {
      const { data: tpl } = await sb.from('excel_templates').select('spec,name').eq('id', tid).single();
      if (tpl?.spec) spec = tpl.spec;
    }
    if (!spec) {
      const { data: def } = await sb.from('excel_templates')
        .select('spec').eq('is_default', true).limit(1).maybeSingle();
      spec = def?.spec || defaultSpec();
    }

    const photos = await fetchPhotos((items || []).map((i) => i.snapshot?.photo_url));

    // Çalışma kitabı bellekte tamamlanır; böylece hata olursa akış başlamadan
    // düzgün bir JSON hatası dönebiliriz.
    const wb = await buildWorkbook({ project, rooms: rooms || [], items, spec, photos: photos.map });

    const stamp = new Date().toISOString().slice(0, 10).split('-').reverse().join('.');
    const filename = `${slug(project.name)}_YUK_LISTESI_${stamp}.xlsx`;

    // Yanıtı akışla gönder: Vercel'in arabellekli yanıtlar için koyduğu
    // 4,5 MB sınırına takılmadan büyük dosyalar da indirilebilir.
    const pass = new PassThrough();
    wb.xlsx.write(pass).then(
      () => pass.end(),
      (err) => pass.destroy(err)
    );

    const headers = {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    };
    if (photos.skipped) {
      headers['X-Yuk-Uyari'] = `${photos.skipped} fotograf eklenemedi`;
      headers['Access-Control-Expose-Headers'] = 'X-Yuk-Uyari';
    }

    return new NextResponse(Readable.toWeb(pass), { headers });
  } catch (e) {
    return NextResponse.json(
      { error: 'Excel üretilemedi: ' + (e?.message || 'bilinmeyen hata') },
      { status: 500 }
    );
  }
}
