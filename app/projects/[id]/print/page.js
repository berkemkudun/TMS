'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '../../../../lib/supabase';

export default function ProjectPrint() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  useEffect(() => {
    supabase.from('projects').select('*').eq('id', id).single().then(({ data }) => setP(data));
  }, [id]);
  if (!p) return null;
  return (
    <div style={{ background: '#fff', color: '#1a2233', minHeight: '100vh', fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
      <style>{`@media print { .no-print { display: none !important; } } body { background: #fff !important; }`}</style>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '32px 24px' }}>
        <button className="no-print" onClick={() => window.print()}
          style={{ background: '#2f7bff', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 600, marginBottom: 20, cursor: 'pointer' }}>
          🖨 PDF olarak kaydet / Yazdır
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, borderBottom: '3px solid #2f7bff', paddingBottom: 16 }}>
          <img src="/logo.png" alt="" style={{ width: 56, height: 56, borderRadius: 12 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 20, color: '#0b1e3f' }}>LIGHT RAY YACHTS</div>
            <div style={{ fontSize: 13, color: '#5a6b85' }}>Proje Kapanış Raporu</div>
          </div>
        </div>
        <h1 style={{ fontSize: 22, margin: '22px 0 6px', color: '#0b1e3f' }}>{p.name}</h1>
        <div style={{ fontSize: 13, color: '#5a6b85', marginBottom: 20 }}>
          {[p.boat && `Tekne: ${p.boat}`, `Hazırlayan: ${p.owner}`,
            p.completed_at && `Tamamlanma: ${new Date(p.completed_at).toLocaleDateString('tr-TR')}`].filter(Boolean).join('  ·  ')}
        </div>
        <div style={{ fontSize: 14.5, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{p.final_report || 'Genel rapor henüz oluşturulmadı.'}</div>
        <div style={{ marginTop: 30, paddingTop: 14, borderTop: '1px solid #dde5f0', fontSize: 11.5, color: '#8aa4c8', textAlign: 'center' }}>
          TMS Teknoloji Yönetim Sistemleri · Bu rapor TMS Raporlar uygulamasıyla oluşturulmuştur
        </div>
      </div>
    </div>
  );
}
