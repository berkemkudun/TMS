import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// E-posta bildirimi (opsiyonel, Resend): alıcı adresleri kullanıcıların
// Ayarlar sayfasına girdiği e-postalardan okunur.
export async function POST(req) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return NextResponse.json({ skipped: true });
  try {
    const { users, title, body, url } = await req.json();
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
    );
    const { data } = await supabase.from('user_settings').select('user_name, email').in('user_name', users || []);
    const to = (data || []).map((r) => r.email).filter((e) => e && e.includes('@'));
    if (!to.length) return NextResponse.json({ skipped: true });
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM || 'TMS <onboarding@resend.dev>',
        to, subject: title,
        html: `<p>${body}</p>${url ? `<p><a href="${url}">Uygulamada aç</a></p>` : ''}<p style="color:#888;font-size:12px">TMS Raporlar</p>`,
      }),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
