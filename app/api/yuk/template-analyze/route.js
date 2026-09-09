import { NextResponse } from 'next/server';
import { analyzeTemplate } from '../../../../lib/yuk/excelAnalyze';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(req) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Dosya bulunamadı.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: 'Dosya çok büyük (en fazla 25 MB).' }, { status: 413 }
      );
    }
    const name = file.name || 'sablon.xlsx';
    if (!/\.(xlsx|xlsm)$/i.test(name)) {
      return NextResponse.json(
        { error: 'Yalnızca .xlsx / .xlsm dosyaları okunabilir. (.xls dosyasını Excel’de "Farklı Kaydet → .xlsx" ile dönüştürün.)' },
        { status: 415 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const spec = await analyzeTemplate(buf, name);

    return NextResponse.json({ spec });
  } catch (e) {
    return NextResponse.json(
      { error: 'Şablon okunamadı: ' + (e?.message || 'bilinmeyen hata') },
      { status: 500 }
    );
  }
}
