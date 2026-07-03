import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

export const maxDuration = 30;

export async function POST(req) {
  try {
    const { reports } = await req.json();
    if (!process.env.ANTHROPIC_API_KEY) {
      const open = reports.reduce((n, r) => n + (r.findings || []).filter((f) => f.status !== 'çözüldü').length, 0);
      return NextResponse.json({
        text: `Demo özet: Toplam ${reports.length} rapor ve ${open} açık bulgu var. Anthropic API anahtarı eklendiğinde Claude burada detaylı yönetici özeti hazırlayacak.`,
      });
    }
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 700,
      messages: [{
        role: 'user',
        content: `TMS Teknoloji Yönetim Sistemleri kusur takip verisi (JSON): ${JSON.stringify(reports).slice(0, 12000)}\n\n` +
          `Bu verilerden Türkçe, kısa bir yönetici özeti çıkar: kaç açık iş var, öncelikli konular neler, hangi tekne/konumda yoğunlaşma var, ne önerirsin. En fazla 6-7 cümle, madde işareti kullanma, doğal paragraf yaz. SADECE özeti yaz.`,
      }],
    });
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
