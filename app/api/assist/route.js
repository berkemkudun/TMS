import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

export const maxDuration = 30;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req) {
  try {
    const { instruction, draft, context } = await req.json();
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json({
        text: `Merhaba,\n\n${instruction}\n\n(Demo modu: Anthropic API anahtarı eklendiğinde bu mesajı Claude yazacak.)\n\nİyi çalışmalar.`,
      });
    }
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 800,
      messages: [
        {
          role: 'user',
          content:
            `TMS Teknoloji Yönetim Sistemleri ekibi içinde kısa bir iç yazışma mesajı hazırla. Türkçe, net ve profesyonel ama samimi olsun. ` +
            (context ? `Bağlam: ${context}\n` : '') +
            (draft ? `Mevcut taslak: "${draft}"\n` : '') +
            `İstek: ${instruction}\n` +
            `SADECE mesaj metnini yaz, açıklama ekleme.`,
        },
      ],
    });
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
