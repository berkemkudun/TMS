'use client';

const SEV_COLOR = { 'yüksek': '#c0392b', 'orta': '#d68910', 'düşük': '#7f8c8d' };
const DECK_NAMES = { MD: 'Main Deck', LD: 'Lower Deck', UD: 'Upper Deck', FLYDECK: 'Flydeck', SUNDECK: 'Sundeck', BRIDGE: 'Bridge', ER: 'Engine Room', GALLEY: 'Galley', CREW: 'Crew Area', FOREDECK: 'Foredeck', AFTDECK: 'Aft Deck', LAZARETTE: 'Lazarette', EXT: 'Exterior' };
const ph = (p) => (typeof p === 'string' ? { url: p, deck: '' } : p);

export default function ReportView({ report: r, printable }) {
  return (
    <div style={{ background: '#fff', color: '#1a2233', minHeight: '100vh', fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
      <style>{`@media print { .no-print { display: none !important; } } body { background: #fff !important; }`}</style>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '32px 24px' }}>
        {printable && (
          <button className="no-print" onClick={() => window.print()}
            style={{ background: '#2f7bff', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 600, marginBottom: 20, cursor: 'pointer' }}>
            🖨 PDF olarak kaydet / Yazdır
          </button>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, borderBottom: '3px solid #2f7bff', paddingBottom: 16 }}>
          <img src="/logo.png" alt="" style={{ width: 56, height: 56, borderRadius: 12 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 20, color: '#0b1e3f' }}>LIGHT RAY YACHTS</div>
            <div style={{ fontSize: 13, color: '#5a6b85' }}>Kusur Tespit Raporu</div>
          </div>
        </div>

        <h1 style={{ fontSize: 22, margin: '22px 0 6px', color: '#0b1e3f' }}>{r.title}</h1>
        <div style={{ fontSize: 13, color: '#5a6b85', marginBottom: 18 }}>
          {[r.boat && `Tekne: ${r.boat}`, r.location && `Konum: ${r.location}`,
            `Hazırlayan: ${r.owner}`, new Date(r.created_at).toLocaleDateString('tr-TR'),
            `Durum: ${r.status}`].filter(Boolean).join('  ·  ')}
        </div>

        {r.summary && <p style={{ fontSize: 14.5, lineHeight: 1.6, marginBottom: 22 }}>{r.summary}</p>}

        <h2 style={{ fontSize: 16, color: '#0b1e3f', margin: '0 0 12px' }}>Bulgular ({(r.findings || []).length})</h2>
        {(r.findings || []).map((f, i) => (
          <div key={i} style={{ border: '1px solid #dde5f0', borderLeft: `4px solid ${SEV_COLOR[f.severity] || '#7f8c8d'}`, borderRadius: 10, padding: '12px 14px', marginBottom: 10, pageBreakInside: 'avoid' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14.5 }}>{i + 1}. {f.item}</strong>
              <span style={{ fontSize: 12, color: '#5a6b85' }}>
                Önem: <b style={{ color: SEV_COLOR[f.severity] }}>{f.severity}</b> · Durum: {f.status || 'bekliyor'}{f.assignee ? ` · Sorumlu: ${f.assignee}` : ''}{f.due ? ` · Termin: ${new Date(f.due).toLocaleDateString('tr-TR')}` : ''}
              </span>
            </div>
            {f.suggestion && <div style={{ fontSize: 13.5, color: '#3a4a63', marginTop: 5 }}>Öneri: {f.suggestion}</div>}
            {f.photo != null && (r.photos || [])[f.photo] && (
              <img src={ph(r.photos[f.photo]).url} alt="" style={{ width: 160, borderRadius: 8, marginTop: 8, border: '1px solid #dde5f0' }} />
            )}
          </div>
        ))}

        {(r.photos || []).length > 0 && (() => {
          const groups = {};
          r.photos.map(ph).forEach((p) => { const k = p.deck || ''; (groups[k] = groups[k] || []).push(p.url); });
          return (
            <>
              <h2 style={{ fontSize: 16, color: '#0b1e3f', margin: '24px 0 12px' }}>Fotoğraflar ({r.photos.length})</h2>
              {Object.entries(groups).map(([d, urls]) => (
                <div key={d || 'x'} style={{ marginBottom: 14 }}>
                  {d && <div style={{ fontSize: 13, fontWeight: 700, color: '#2f7bff', marginBottom: 6 }}>{d} — {DECK_NAMES[d] || d}</div>}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {urls.map((url, i) => (
                      <img key={i} src={url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, border: '1px solid #dde5f0' }} />
                    ))}
                  </div>
                </div>
              ))}
            </>
          );
        })()}

        <div style={{ marginTop: 30, paddingTop: 14, borderTop: '1px solid #dde5f0', fontSize: 11.5, color: '#8aa4c8', textAlign: 'center' }}>
          TMS Teknoloji Yönetim Sistemleri · Bu rapor TMS Raporlar uygulamasıyla oluşturulmuştur
        </div>
      </div>
    </div>
  );
}
