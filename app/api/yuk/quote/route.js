import { NextResponse } from 'next/server';
import { Readable, PassThrough } from 'stream';
import { createClient } from '@supabase/supabase-js';
import { buildQuoteWorkbook, quoteSpec } from '../../../../lib/yuk/excelQuote';
import { fetchPhotos, slug, stamp } from '../../../../lib/yuk/exportShared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel Hobby planında üst sınır 60 sn'dir.
export const maxDuration = 60;

const db = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
);

export async function POST(req) {
  try {
    const { projectId, templateId, showInternal } = await req.json();
    if (!projectId) return NextResponse.json({ error: 'Proje belirtilmedi.' }, { status: 400 });

    const sb = db();
    const [{ data: project, error: pe }, { data: rooms }, { data: items }, { data: company }] =
      await Promise.all([
        sb.from('load_projects').select('*').eq('id', projectId).single(),
        sb.from('load_project_rooms').select('*').eq('project_id', projectId).order('sort_order'),
        sb.from('load_project_items').select('*').eq('project_id', projectId).order('sort_order'),
        sb.from('company_profile').select('*').eq('id', 'default').maybeSingle(),
      ]);

    if (pe || !project) return NextResponse.json({ error: 'Proje bulunamadı.' }, { status: 404 });
    if (!items?.length) {
      return NextResponse.json(
        { error: 'Projede hiç kalem yok. Önce mahal ekleyip cihaz atayın.' }, { status: 400 }
      );
    }

    // Şablon: istek > projenin teklif şablonu > varsayılan teklif şablonu
    let spec = null;
    const tid = templateId || project.quote_template_id;
    if (tid) {
      const { data: tpl } = await sb.from('excel_templates').select('spec').eq('id', tid).single();
      if (tpl?.spec) spec = tpl.spec;
    }
    if (!spec) {
      const { data: def } = await sb.from('excel_templates')
        .select('spec').eq('kind', 'teklif').eq('is_default', true).limit(1).maybeSingle();
      spec = def?.spec || quoteSpec();
    }
    if (showInternal) {
      spec = { ...spec, options: { ...(spec.options || {}), showInternal: true } };
    }

    const photos = await fetchPhotos((items || []).map((i) => i.snapshot?.photo_url));

    // Çalışma kitabı bellekte tamamlanır; hata olursa akış başlamadan JSON döner.
    const wb = await buildQuoteWorkbook({
      project,
      company: company || { title: 'TMS Teknoloji Yönetim Sistemleri', branches: [] },
      rooms: rooms || [], items, spec, photos: photos.map,
    });

    const filename = `${slug(project.name)}_TEKLIF_${stamp()}.xlsx`;
    const pass = new PassThrough();
    wb.xlsx.write(pass).then(() => pass.end(), (err) => pass.destroy(err));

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
      { error: 'Teklif üretilemedi: ' + (e?.message || 'bilinmeyen hata') },
      { status: 500 }
    );
  }
}
