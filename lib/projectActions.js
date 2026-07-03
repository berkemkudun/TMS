import { supabase } from './supabase';
import { computeManHours } from './manhours';

// Projeyi bitirir: proje + bağlı tüm raporlar "tamamlandı" olur, genel rapor otomatik üretilir.
export async function finishProject(projectId) {
  const { data: project } = await supabase.from('projects').select('*').eq('id', projectId).single();
  if (!project) throw new Error('Proje bulunamadı');

  await supabase.from('projects').update({
    status: 'tamamlandı',
    completed_at: new Date().toISOString(),
  }).eq('id', projectId);

  await supabase.from('reports').update({ status: 'tamamlandı' }).eq('project_id', projectId);

  const { data: reports } = await supabase.from('reports').select('*').eq('project_id', projectId);
  const list = reports || [];
  if (!list.length) return;

  const mh = computeManHours(list, project.workers);
  const compact = list.map((r) => ({
    title: r.title, deck: r.deck, location: r.location, boat: r.boat,
    status: 'tamamlandı', owner: r.owner, date: r.created_at, summary: r.summary,
    findings: (r.findings || []).map((f) => ({ item: f.item, severity: f.severity, status: f.status, suggestion: f.suggestion, assignee: f.assignee })),
  }));
  const res = await fetch('/api/final-report', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: { name: project.name, boat: project.boat }, reports: compact, manhours: mh }),
  });
  const data = await res.json();
  if (res.ok && data.text) {
    await supabase.from('projects').update({ final_report: data.text }).eq('id', projectId);
  }
}
