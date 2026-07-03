import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

export const maxDuration = 60;

export async function POST(req) {
  try {
    const { project, reports, manhours } = await req.json();
    const mhText = manhours
      ? `\nİŞÇİLİK VERİSİ: ${manhours.days} çalışma günü, günlük süreler toplamı ${manhours.totalHours} saat, kullanılan adam sayısı ${manhours.workersUsed}, TOPLAM ADAM-SAAT: ${manhours.manHours}. Kişi bazlı bulgu sayıları: ${(manhours.assignees || []).map((a) => a.name + ': ' + a.count).join(', ') || 'atama yok'}.`
      : '';
    if (!process.env.ANTHROPIC_API_KEY) {
      const total = reports.reduce((n, r) => n + (r.findings || []).length, 0);
      const solved = reports.reduce((n, r) => n + (r.findings || []).filter((f) => f.status === 'çözüldü').length, 0);
      return NextResponse.json({
        text: `GENEL PROJE RAPORU (Demo)\n\nProje: ${project.name}${project.boat ? ' — ' + project.boat : ''}\nToplam ${reports.length} rapor, ${total} bulgu tespit edildi, ${solved} tanesi çözüldü.${manhours ? `\nİşçilik: ${manhours.days} gün, ${manhours.workersUsed} adam, toplam ${manhours.manHours} adam-saat.` : ''}\n\nAnthropic API anahtarı eklendiğinde Claude burada bölüm bölüm detaylı, profesyonel bir kapanış raporu hazırlayacak.`,
      });
    }
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 2500,
      messages: [{
        role: 'user',
        content:
          `TMS Teknoloji Yönetim Sistemleri için profesyonel bir PROJE KAPANIŞ RAPORU hazırla.\n` +
          `Proje: ${project.name}${project.boat ? ' — Tekne: ' + project.boat : ''}\n` +
          `Proje verileri (JSON): ${JSON.stringify(reports).slice(0, 20000)}${mhText}\n\n` +
          `Türkçe yaz. Yapı: 1) Yönetici Özeti (kısa paragraf), 2) Bölüm Bazlı Durum (deck kodlarına göre: MD=Main Deck, LD=Lower Deck, UD=Upper Deck, FLYDECK, SUNDECK, BRIDGE, ER=Engine Room, GALLEY, CREW, FOREDECK, AFTDECK, LAZARETTE, EXT=Exterior), 3) Öne Çıkan Bulgular ve Çözümler, 4) Kalan Açık İşler (varsa), 5) İşçilik Özeti (işçilik verisi verildiyse: çalışma günü, adam sayısı ve toplam adam-saat rakamlarını net yaz), 6) Genel Değerlendirme ve Öneriler.\n` +
          `Başlıkları BÜYÜK HARFLE yaz, madde işareti yerine düz paragraf ve numaralı satır kullan. Müşteriye sunulabilecek ciddiyette, net ve profesyonel olsun. SADECE raporu yaz.`,
      }],
    });
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
