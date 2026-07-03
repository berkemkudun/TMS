'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Shell from '../../components/Shell';
import { supabase, deckName } from '../../../lib/supabase';
import { finishProject } from '../../../lib/projectActions';
import { computeManHours } from '../../../lib/manhours';

export default function ProjectDetail() {
  const { id } = useParams();
  const router = useRouter();
  const [p, setP] = useState(null);
  const [reports, setReports] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const { data } = await supabase.from('projects').select('*').eq('id', id).single();
    setP(data);
    const { data: reps } = await supabase.from('reports').select('*').eq('project_id', id).order('created_at', { ascending: false });
    setReports(reps || []);
  }
  useEffect(() => { load(); }, [id]);

  if (!p) return <Shell><div className="card muted">Yükleniyor…</div></Shell>;

  const totalFindings = reports.flatMap((r) => r.findings || []);
  const open = totalFindings.filter((f) => f.status !== 'çözüldü').length;

  async function toggleStatus() {
    if (p.status === 'tamamlandı') {
      await supabase.from('projects').update({ status: 'devam', completed_at: null }).eq('id', id);
      await load();
      return;
    }
    if (open > 0 && !confirm(`Hâlâ ${open} açık bulgu var. Yine de proje bitirilsin mi? (Projeye bağlı tüm raporlar da kapanır)`)) return;
    setBusy('final');
    try { await finishProject(id); } catch (e) { setError(e.message); }
    setBusy('');
    await load();
  }

  async function setWorkers(n) {
    const workers = n === '' ? null : Math.max(1, parseInt(n) || 1);
    setP({ ...p, workers });
    await supabase.from('projects').update({ workers }).eq('id', id);
  }

  async function generateFinal() {
    setBusy('final'); setError('');
    try {
      const compact = reports.map((r) => ({
        title: r.title, deck: r.deck, location: r.location, boat: r.boat,
        status: r.status, owner: r.owner, date: r.created_at,
        summary: r.summary,
        findings: (r.findings || []).map((f) => ({ item: f.item, severity: f.severity, status: f.status, suggestion: f.suggestion })),
      }));
      const res = await fetch('/api/final-report', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: { name: p.name, boat: p.boat }, reports: compact, manhours: computeManHours(reports, p.workers) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Rapor oluşturulamadı');
      await supabase.from('projects').update({ final_report: data.text }).eq('id', id);
      load();
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  async function remove() {
    if (!confirm('Proje silinsin mi? (Raporlar silinmez, projesiz kalır)')) return;
    await supabase.from('projects').delete().eq('id', id);
    router.push('/projects');
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h1 className="h1">{p.name}</h1>
        <span className={`badge ${p.status === 'tamamlandı' ? 'done' : 'open'}`}>{p.status}</span>
      </div>
      <p className="muted" style={{ marginTop: 4 }}>
        {[p.boat, `Oluşturan: ${p.owner}`, new Date(p.created_at).toLocaleDateString('tr-TR')].filter(Boolean).join(' · ')}
      </p>

      <div className="stat-grid">
        <div className="card stat"><div className="num">{reports.length}</div><div className="lbl">Rapor</div></div>
        <div className="card stat"><div className="num">{totalFindings.length}</div><div className="lbl">Toplam bulgu</div></div>
        <div className="card stat"><div className="num">{open}</div><div className="lbl">Açık bulgu</div></div>
        <div className="card stat"><div className="num">{totalFindings.length ? Math.round(((totalFindings.length - open) / totalFindings.length) * 100) : 0}%</div><div className="lbl">Tamamlanma</div></div>
      </div>


      {(() => {
        const mh = computeManHours(reports, p.workers);
        return (
          <div className="card" style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>👷 İşçilik (adam-saat)</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
              <span className="muted" style={{ fontSize: 13.5 }}>Adam sayısı:</span>
              <input className="input" type="number" min="1" style={{ width: 80, padding: '8px 10px' }}
                value={p.workers ?? ''} placeholder={String(mh.assignees.length || 1)}
                onChange={(e) => setWorkers(e.target.value)} />
              <span className="muted" style={{ fontSize: 12.5 }}>(boş bırakılırsa sorumlu atanan kişi sayısı kullanılır)</span>
            </div>
            <p style={{ fontSize: 14.5, lineHeight: 1.6 }}>
              <b>{mh.days}</b> çalışma günü · günlük süreler toplamı <b>{mh.totalHours} saat</b> · <b>{mh.workersUsed}</b> adam
              → toplam <b style={{ color: 'var(--ice)' }}>{mh.manHours} adam-saat</b>
            </p>
            {mh.assignees.length > 0 && (
              <p className="muted" style={{ marginTop: 6, fontSize: 13 }}>
                Kişi bazlı bulgular: {mh.assignees.map((a) => `${a.name} (${a.count})`).join(', ')}
              </p>
            )}
          </div>
        );
      })()}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        <button className={`btn ${p.status === 'tamamlandı' ? 'secondary' : ''}`} style={{ width: 'auto' }} onClick={toggleStatus}>
          {p.status === 'tamamlandı' ? '↺ Projeyi yeniden aç' : '✓ Projeyi bitir'}
        </button>
        <button className="btn secondary" style={{ width: 'auto' }} disabled={!reports.length || busy === 'final'} onClick={generateFinal}>
          {busy === 'final' ? <span className="spinner" /> : '✦ Genel rapor oluştur'}
        </button>
        {p.final_report && (
          <a href={`/projects/${id}/print`} className="btn secondary" style={{ width: 'auto' }}>🖨 Genel raporu PDF yap</a>
        )}
        <button className="btn danger" style={{ width: 'auto' }} onClick={remove}>Sil</button>
      </div>
      {error && <p style={{ color: 'var(--danger)', marginBottom: 12, fontSize: 14 }}>{error}</p>}

      {p.final_report && (
        <div className="card" style={{ marginBottom: 20, borderLeft: '3px solid var(--blue)' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>✦ Genel proje raporu</div>
          <p style={{ fontSize: 14.5, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{p.final_report}</p>
        </div>
      )}

      <h2 style={{ fontSize: 16, marginBottom: 10 }}>Proje raporları</h2>
      {reports.length === 0 && <div className="card muted">Bu projeye bağlı rapor yok. Yeni rapor oluştururken proje seçebilirsin.</div>}
      {reports.map((r) => (
        <a key={r.id} href={`/reports/${r.id}`} className="list-item">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 15 }}>{r.title}</strong>
            <span className={`badge ${r.status === 'tamamlandı' ? 'done' : 'open'}`}>{r.status}</span>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            {[r.deck && deckName(r.deck).split(' (')[0], r.location, `${(r.findings || []).length} bulgu`].filter(Boolean).join(' · ')}
          </div>
        </a>
      ))}
    </Shell>
  );
}
