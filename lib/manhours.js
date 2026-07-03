// Adam-saat hesabı: bulgu ekleme zamanlarından çalışma günleri ve süreleri çıkarılır.
// Aynı gün içindeki ilk ve son bulgu arası "çalışma süresi" sayılır (en az 1 saat).
export function computeManHours(reports, workersOverride) {
  const byDay = {};
  const assigneeCounts = {};
  reports.forEach((r) => {
    (r.findings || []).forEach((f) => {
      const ts = new Date(f.ts || r.created_at);
      const day = ts.toISOString().slice(0, 10);
      (byDay[day] = byDay[day] || []).push(ts.getTime());
      const a = (f.assignee || '').trim();
      if (a) assigneeCounts[a] = (assigneeCounts[a] || 0) + 1;
    });
  });
  let totalHours = 0;
  Object.values(byDay).forEach((times) => {
    const span = (Math.max(...times) - Math.min(...times)) / 3600000;
    totalHours += Math.max(1, Math.round(span * 10) / 10);
  });
  totalHours = Math.round(totalHours * 10) / 10;
  const assignees = Object.entries(assigneeCounts).map(([name, count]) => ({ name, count }));
  const workersUsed = workersOverride || assignees.length || 1;
  return {
    days: Object.keys(byDay).length,
    totalHours,
    workersUsed,
    manHours: Math.round(totalHours * workersUsed * 10) / 10,
    assignees,
  };
}
