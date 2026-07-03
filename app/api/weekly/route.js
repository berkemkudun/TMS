import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Haftalık otomatik özet — vercel.json'daki cron her pazartesi 08:00'de bu adresi çağırır.
export const maxDuration = 60;

const SUFFIX = 'lryachts-7k3mq2';
const USERS = ['MBB', 'ADY', 'BK', 'ECP'];
const topicFor = (u) => `tmsraporlar-${u.toLowerCase().replace('İ', 'i').replace('ı', 'i')}-${SUFFIX}`;
const enc = (t) => '=?UTF-8?B?' + Buffer.from(t, 'utf-8').toString('base64') + '?=';

export async function GET() {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
    );
    const { data: reports } = await supabase.from('reports').select('*');
    const list = reports || [];
    const findings = list.flatMap((r) => r.findings || []);
    const open = findings.filter((f) => f.status !== 'çözüldü');
    const overdue = open.filter((f) => f.due && new Date(f.due) < new Date());
    const high = open.filter((f) => f.severity === 'yüksek');

    let text = `Haftalık durum: ${list.length} rapor, ${open.length} açık bulgu (${high.length} yüksek öncelikli, ${overdue.length} gecikmiş).`;

    if (process.env.ANTHROPIC_API_KEY && list.length) {
      const Anthropic = (await import('@anthropic-ai/sdk')).default;
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const compact = list.map((r) => ({ title: r.title, deck: r.deck, status: r.status, findings: (r.findings || []).map((f) => ({ item: f.item, severity: f.severity, status: f.status, due: f.due })) }));
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-4-5', max_tokens: 400,
        messages: [{ role: 'user', content: `TMS Teknoloji Yönetim Sistemleri haftalık durum bildirimi için 3-4 cümlelik Türkçe özet yaz (açık işler, öncelikler, gecikmeler). Veri: ${JSON.stringify(compact).slice(0, 10000)}. SADECE özeti yaz.` }],
      });
      text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
    }

    await Promise.allSettled(USERS.map((u) =>
      fetch(`https://ntfy.sh/${topicFor(u)}`, {
        method: 'POST', body: text,
        headers: { 'Title': enc('📋 Haftalık TMS özeti'), 'Tags': 'calendar' },
      })
    ));
    return NextResponse.json({ ok: true, sent: text });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
