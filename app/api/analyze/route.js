import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

export const maxDuration = 60;

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req) {
  try {
    const { images, note } = await req.json(); // images: [{ media_type, data(base64) }]
    if (!images?.length) {
      return NextResponse.json({ error: 'Fotoğraf yok' }, { status: 400 });
    }

    // Demo modu: Anthropic anahtarı henüz eklenmediyse örnek rapor döner
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json({
        title: note ? `${note} — Demo Rapor` : 'Demo Rapor (API anahtarı bekleniyor)',
        summary: 'Bu bir demo raporudur. Anthropic API anahtarı Vercel\'e eklendiğinde Claude fotoğrafları gerçekten analiz edecek.',
        findings: [
          { item: 'Kapı kulbu eksik (örnek bulgu)', severity: 'yüksek', suggestion: 'Orijinal kulp sipariş edilip montajı yapılmalı' },
          { item: 'Kapı kenarında hafif çizik (örnek bulgu)', severity: 'düşük', suggestion: 'Rötuş boyası ile giderilebilir' },
        ],
      });
    }

    const content = images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.media_type, data: img.data },
    }));
    content.push({
      type: 'text',
      text:
        `Sen TMS Teknoloji Yönetim Sistemleri için çalışan bir teknik servis ve kalite kontrol uzmanısın (yat, villa, rezidans ve kurumsal otomasyon sistemleri). ` +
        `Yukarıdaki fotoğraf(lar)ı incele ve bir kusur/durum tespit raporu çıkar. ` +
        `Eksik parçalar (örn. kapı kulbu eksik), hasarlar, çizikler, montaj hataları, ` +
        `temizlik sorunları ve iyileştirme önerilerini yakala. ` +
        (note ? `Kullanıcının notu: "${note}". ` : '') +
        `SADECE şu JSON formatında yanıt ver, başka hiçbir şey yazma:\n` +
        `Konum/bölüm için şu kısaltmaları kullan ve yazıyla söylenirse tanı (tekne projelerinde örn. "main deck"=MD): ` +
        `MD=Main Deck, LD=Lower Deck, UD=Upper Deck, FLYDECK, SUNDECK, BRIDGE=Köprüüstü, ER=Engine Room/Makine Dairesi, ` +
        `GALLEY=Mutfak, CREW=Mürettebat, FOREDECK=Baş Güverte, AFTDECK=Kıç Güverte, LAZARETTE, EXT=Dış Cephe/Gövde. ` +
        `{"title": "kısa rapor başlığı (Türkçe, bölüm kodunu başa koy: örn. MD Owner Cabin - Kapı)", ` +
        `"deck": "bölüm kodu (yukarıdaki listeden, tahmin edebiliyorsan)", ` +
        `"summary": "1-2 cümle genel özet", ` +
        `"findings": [{"item": "tespit edilen sorun", "severity": "düşük|orta|yüksek", "suggestion": "öneri"}]}`,
    });

    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 1500,
      messages: [{ role: 'user', content }],
    });

    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    return NextResponse.json(parsed);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Analiz başarısız: ' + e.message }, { status: 500 });
  }
}
