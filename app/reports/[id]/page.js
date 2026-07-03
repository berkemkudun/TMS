'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Shell from '../../components/Shell';
import { supabase, USERS, DECKS, deckName } from '../../../lib/supabase';
import { getUserFromCookie } from '../../../lib/auth';
import { notifyUsers } from '../../../lib/notify';
import { finishProject } from '../../../lib/projectActions';

const FSTATUS = { bekliyor: 'open', 'siparişte': '', 'çözüldü': 'done' };
const isOverdue = (f) => f.due && (f.status || 'bekliyor') !== 'çözüldü' && new Date(f.due) < new Date(new Date().toDateString());
// Eski (string) ve yeni ({url, deck}) fotoğraf formatlarını normalize et
const ph = (p) => (typeof p === 'string' ? { url: p, deck: '' } : p);

export default function ReportDetail() {
  const { id } = useParams();
  const router = useRouter();
  const [r, setR] = useState(null);
  const [projects, setProjects] = useState([]);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [origShared, setOrigShared] = useState([]);
  const u = typeof document !== 'undefined' ? getUserFromCookie() : null;

  useEffect(() => {
    supabase.from('reports').select('*').eq('id', id).single().then(({ data }) => {
      setR(data);
      setOrigShared(data?.shared_with || []);
      if (data?.share_token) setShareUrl(`${window.location.origin}/share/${data.share_token}`);
    });
    supabase.from('projects').select('id, name, status').order('created_at', { ascending: false })
      .then(({ data }) => setProjects(data || []));
  }, [id]);

  if (!r) return <Shell><div className="card muted">Yükleniyor…</div></Shell>;

  const photos = (r.photos || []).map(ph);
  const photoGroups = {};
  photos.forEach((p, i) => {
    const k = p.deck || 'Diğer';
    (photoGroups[k] = photoGroups[k] || []).push({ ...p, i });
  });

  function setFinding(i, key, val) {
    const f = [...(r.findings || [])];
    f[i] = { ...f[i], [key]: val };
    setR({ ...r, findings: f });
  }
  function setPhotoDeck(i, d) {
    const arr = photos.map((p, j) => (j === i ? { url: p.url, deck: d } : { url: p.url, deck: p.deck }));
    setR({ ...r, photos: arr });
  }
  function toggleShare(name) {
    const s = new Set(r.shared_with || []);
    s.has(name) ? s.delete(name) : s.add(name);
    setR({ ...r, shared_with: [...s] });
  }

  async function save() {
    setBusy(true); setSaved(false);
    await supabase.from('reports').update({
      title: r.title, summary: r.summary, findings: r.findings, photos: r.photos,
      shared_with: r.shared_with, status: r.status, boat: r.boat, location: r.location,
      deck: r.deck, project_id: r.project_id,
    }).eq('id', id);
    const newly = (r.shared_with || []).filter((n) => !origShared.includes(n));
    if (newly.length) {
      notifyUsers(newly, '🔗 Rapor paylaşıldı', `${u} seninle bir rapor paylaştı: ${r.title}`,
        `${window.location.origin}/reports/${id}`);
      setOrigShared(r.shared_with || []);
    }
    setBusy(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function remove() {
    if (!confirm('Bu rapor silinsin mi?')) return;
    await supabase.from('reports').delete().eq('id', id);
    router.push('/reports');
  }

  async function ensureShareToken() {
    if (r.share_token) return `${window.location.origin}/share/${r.share_token}`;
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    await supabase.from('reports').update({ share_token: token }).eq('id', id);
    setR({ ...r, share_token: token });
    const url = `${window.location.origin}/share/${token}`;
    setShareUrl(url);
    return url;
  }

  async function makeShareLink() {
    const url = await ensureShareToken();
    setShareUrl(url);
    try { await navigator.clipboard.writeText(url); } catch {}
  }

  async function mailReport() {
    const url = await ensureShareToken();
    const lines = (r.findings || []).map((f, i) =>
      `${i + 1}. ${f.item} (Önem: ${f.severity}, Durum: ${f.status || 'bekliyor'}${f.assignee ? ', Sorumlu: ' + f.assignee : ''})`
    );
    const subject = `TMS Teknoloji Yönetim Sistemleri Raporu: ${r.title}`;
    const body =
      `${r.title}\n` +
      [r.boat && `Tekne: ${r.boat}`, r.deck && `Bölüm: ${deckName(r.deck)}`, r.location && `Konum: ${r.location}`].filter(Boolean).join(' · ') + '\n\n' +
      (r.summary ? r.summary + '\n\n' : '') +
      `BULGULAR:\n${lines.join('\n')}\n\n` +
      `Raporun tamamını (fotoğraflar dahil) görüntülemek ve PDF indirmek için:\n${url}\n\n` +
      `Hazırlayan: ${r.owner} — TMS Teknoloji Yönetim Sistemleri`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h1 className="h1">Rapor</h1>
        <span className={`badge ${r.status === 'tamamlandı' ? 'done' : 'open'}`}>{r.status}</span>
      </div>
      <p className="muted" style={{ marginTop: 4 }}>
        {[r.deck && deckName(r.deck).split(' (')[0], r.boat, r.location].filter(Boolean).join(' · ')}{(r.deck || r.boat || r.location) ? ' · ' : ''}
        Oluşturan: {r.owner} · {new Date(r.created_at).toLocaleString('tr-TR')}
      </p>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <a href={`/reports/${id}/print`} className="btn secondary" style={{ width: 'auto', padding: '9px 14px', fontSize: 13 }}>🖨 PDF / Yazdır</a>
        <button className="btn secondary" style={{ width: 'auto', padding: '9px 14px', fontSize: 13 }} onClick={mailReport}>📧 Mail at</button>
        <button className="btn secondary" style={{ width: 'auto', padding: '9px 14px', fontSize: 13 }} onClick={makeShareLink}>🔗 Müşteri linki</button>
      </div>
      {shareUrl && (
        <div className="card" style={{ marginTop: 10, padding: 12 }}>
          <div className="muted" style={{ fontSize: 12 }}>Salt-okunur müşteri linki (kopyalandı):</div>
          <div style={{ fontSize: 13, wordBreak: 'break-all', marginTop: 4 }}>{shareUrl}</div>
        </div>
      )}

      {photos.length > 0 && Object.entries(photoGroups).map(([d, arr]) => (
        <div key={d} style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, color: 'var(--ice)' }}>
            {d === 'Diğer' ? 'Bölümsüz' : `${d} — ${deckName(d).split(' (')[0]}`} ({arr.length})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {arr.map((p) => (
              <div key={p.i} style={{ position: 'relative' }}>
                <img className="photo-preview" style={{ aspectRatio: '1', objectFit: 'cover' }} src={p.url} alt="" />
                <select value={p.deck} onChange={(e) => setPhotoDeck(p.i, e.target.value)}
                  style={{ position: 'absolute', bottom: 3, left: 3, right: 3, fontSize: 11, padding: '3px 4px',
                    background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', borderRadius: 7 }}>
                  <option value="">Bölüm?</option>
                  {DECKS.map((dd) => <option key={dd.code} value={dd.code}>{dd.code}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      ))}

      <datalist id="assignees2">{USERS.map((n) => <option key={n} value={n} />)}</datalist>
      <label className="label">Proje</label>
      <select className="input" value={r.project_id || ''} onChange={(e) => setR({ ...r, project_id: e.target.value || null })}>
        <option value="">Projesiz</option>
        {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
      </select>

      {r.project_id && projects.find((pr) => pr.id === r.project_id)?.status === 'devam' && (
        <button className="btn secondary" style={{ width: 'auto', marginTop: 8, padding: '8px 14px', fontSize: 13 }}
          disabled={busy}
          onClick={async () => {
            if (!confirm('Bu rapora bağlı proje bitirilsin mi? (Projeye bağlı tüm raporlar kapanır, genel rapor otomatik oluşturulur)')) return;
            setBusy(true);
            try { await finishProject(r.project_id); router.push(`/projects/${r.project_id}`); }
            catch (e) { alert(e.message); setBusy(false); }
          }}>
          ✓ Projeyi bitir
        </button>
      )}

      <label className="label">Bölüm (Deck)</label>
      <select className="input" value={r.deck || ''} onChange={(e) => setR({ ...r, deck: e.target.value })}>
        <option value="">Seç…</option>
        {DECKS.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
      </select>

      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <label className="label">Tekne</label>
          <input className="input" value={r.boat || ''} onChange={(e) => setR({ ...r, boat: e.target.value })} />
        </div>
        <div style={{ flex: 1 }}>
          <label className="label">Konum</label>
          <input className="input" value={r.location || ''} onChange={(e) => setR({ ...r, location: e.target.value })} />
        </div>
      </div>
      <label className="label">Başlık</label>
      <input className="input" value={r.title || ''} onChange={(e) => setR({ ...r, title: e.target.value })} />
      <label className="label">Özet</label>
      <textarea className="input" value={r.summary || ''} onChange={(e) => setR({ ...r, summary: e.target.value })} />
      <label className="label">Rapor durumu</label>
      <select className="input" value={r.status} onChange={(e) => setR({ ...r, status: e.target.value })}>
        <option value="açık">Açık</option>
        <option value="tamamlandı">Tamamlandı</option>
      </select>

      <label className="label">Bulgular</label>
      {(r.findings || []).map((f, i) => (
        <div key={i} className="finding">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <span>
              <span className={`badge ${FSTATUS[f.status || 'bekliyor']}`}>{f.status || 'bekliyor'}</span>
              {isOverdue(f) && <span className="badge open" style={{ marginLeft: 6 }}>⏰ gecikti</span>}
              {f.assignee && <span className="badge" style={{ marginLeft: 6 }}>👤 {f.assignee}</span>}
            </span>
            <span className="badge">{f.severity}</span>
          </div>
          <input className="input" style={{ marginBottom: 8 }} value={f.item || ''} onChange={(e) => setFinding(i, 'item', e.target.value)} />
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <select className="input" value={f.severity || 'orta'} onChange={(e) => setFinding(i, 'severity', e.target.value)}>
              <option value="düşük">Düşük</option><option value="orta">Orta</option><option value="yüksek">Yüksek</option>
            </select>
            <select className="input" value={f.status || 'bekliyor'} onChange={(e) => setFinding(i, 'status', e.target.value)}>
              <option value="bekliyor">Bekliyor</option><option value="siparişte">Siparişte</option><option value="çözüldü">Çözüldü</option>
            </select>
          </div>
          <input className="input" value={f.suggestion || ''} placeholder="Öneri" onChange={(e) => setFinding(i, 'suggestion', e.target.value)} />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input className="input" list="assignees2" value={f.assignee || ''} placeholder="Sorumlu" onChange={(e) => setFinding(i, 'assignee', e.target.value)} />
            <input className="input" type="date" value={f.due || ''} onChange={(e) => setFinding(i, 'due', e.target.value)} />
          </div>
          {photos.length > 0 && (
            <div className="thumb-pick">
              {photos.map((p, pi) => (
                <img key={pi} src={p.url} alt="" className={f.photo === pi ? 'sel' : ''}
                  onClick={() => setFinding(i, 'photo', f.photo === pi ? null : pi)} />
              ))}
            </div>
          )}
          <button className="btn danger" style={{ width: 'auto', marginTop: 8, padding: '6px 12px', fontSize: 12 }}
            onClick={() => setR({ ...r, findings: r.findings.filter((_, j) => j !== i) })}>Sil</button>
        </div>
      ))}
      <button className="btn secondary" onClick={() => setR({ ...r, findings: [...(r.findings || []), { item: '', severity: 'orta', suggestion: '', status: 'bekliyor', photo: null, assignee: '', due: '', ts: new Date().toISOString() }] })}>
        ＋ Bulgu ekle
      </button>

      <label className="label">Paylaş (ekip)</label>
      <div style={{ display: 'flex', gap: 8 }}>
        {USERS.filter((n) => n !== r.owner).map((n) => (
          <button key={n} className="btn secondary"
            style={{ width: 'auto', padding: '9px 16px', opacity: (r.shared_with || []).includes(n) ? 1 : 0.5 }}
            onClick={() => toggleShare(n)}>
            {(r.shared_with || []).includes(n) ? '✓ ' : ''}{n}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button className="btn" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : saved ? '✓ Kaydedildi' : 'Kaydet'}</button>
        {u === r.owner && <button className="btn danger" style={{ width: 'auto' }} onClick={remove}>Sil</button>}
      </div>
    </Shell>
  );
}
