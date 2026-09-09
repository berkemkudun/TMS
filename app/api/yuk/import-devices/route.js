import { NextResponse } from 'next/server';
import { extractDevices } from '../../../../lib/yuk/excelImport';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel Hobby planında üst sınır 60 sn'dir.
export const maxDuration = 30;

// Vercel'de istek gövdesi 4,5 MB ile sınırlı.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    const override = form.get('override');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Dosya bulunamadı.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({
        error:
          `Dosya çok büyük (${(file.size / 1024 / 1024).toFixed(1)} MB). Sunucu en fazla 4 MB kabul ediyor. ` +
          'Dosyanın bir kopyasından fotoğrafları silip yeniden deneyin.',
      }, { status: 413 });
    }
    const name = file.name || 'liste.xlsx';
    if (!/\.(xlsx|xlsm)$/i.test(name)) {
      return NextResponse.json(
        { error: 'Yalnızca .xlsx / .xlsm dosyaları okunabilir.' }, { status: 415 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const result = await extractDevices(buf, name, override ? JSON.parse(override) : null);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: 'Dosya okunamadı: ' + (e?.message || 'bilinmeyen hata') },
      { status: 500 }
    );
  }
}
