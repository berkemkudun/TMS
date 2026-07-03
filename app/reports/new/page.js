'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell from '../../components/Shell';
import { supabase, BUCKET, DECKS, USERS } from '../../../lib/supabase';
import { notifyUsers } from '../../../lib/notify';
import { getUserFromCookie } from '../../../lib/auth';
import Annotator from '../../components/Annotator';

const MAX_PHOTOS = 60;
const CHUNK = 8;

function compressImage(file, maxSize, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Sıkıştırma hatası'))), 'image/jpeg', quality);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
const blobToBase64 = (blob) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result.split(',')[1]);
  r.onerror = rej;
  r.readAsDataURL(blob);
});

export default function NewReport() {
  const router = useRouter();
  const camRef = useRef(null);
  const galRef = useRef(null);
  const recRef = useRef(null);
  const [photos, setPhotos] = useState([]); // [{ file, deck }]
  const [boat, setBoat] = useState('');
  const [deck, setDeck] = useState('');
  const [location, setLocation] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState([]);
  const [note, setNote] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [annotating, setAnnotating] = useState(null);

  useEffect(() => { loadProjects(); }, []);
  async function loadProjects() {
    const { data } = await supabase.from('projects').select('id, name, boat')
      .eq('status', 'devam').order('created_at', { ascending: false });
    setProjects(data || []);
  }

  function onPick(e) {
    const picked = Array.from(e.target.files || []).map((f) => ({ file: f, deck, url: URL.createObjectURL(f) }));
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
    setDraft(null); setError('');
    e.target.value = '';
  }
  function setPhotoDeck(i, d) {
    setPhotos(photos.map((p, j) => (j === i ? { ...p, deck: d } : p)));
  }

  async function onProjectSelect(val) {
    if (val === '__new__') {
      const name = prompt('Yeni proje adı:');
      if (!name?.trim()) return;
      const { data, error: e } = await supabase.from('projects')
        .insert({ name: name.trim(), boat, owner: getUserFromCookie() })
        .select().single();
      if (e) { setError('Proje oluşturulamadı: ' + e.message); return; }
      await loadProjects();
      setProjectId(data.id);
      return;
    }
    setProjectId(val);
    const pr = projects.find((x) => x.id === val);
    if (pr?.boat && !boat) setBoat(pr.boat);
  }

  function dictate() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setError('Bu tarayıcı sesli dikteyi desteklemiyor.'); return; }
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SR();
    recRef.current = rec;
    rec.lang = 'tr-TR'; rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e) => {
      const t = Array.from(e.results).slice(e.resultIndex).map((r) => r[0].transcript).join(' ');
      setNote((n) => (n ? n + ' ' : '') + t.trim());
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start(); setListening(true);
  }

  async function analyze() {
    setError('');
    try {
      // Bölüme göre grupla, sonra parçalara ayır — Claude her grupta bölümü bilsin
      const byDeck = {};
      photos.forEach((p, idx) => {
        const k = p.deck || deck || '';
        (byDeck[k] = byDeck[k] || []).push({ ...p, idx });
      });
      const groups = [];
      Object.entries(byDeck).forEach(([d, arr]) => {
        for (let i = 0; i < arr.length; i += CHUNK) groups.push({ deck: d, items: arr.slice(i, i + CHUNK) });
      });
      let title = '', summaries = [], findings = [];
      for (let g = 0; g < groups.length; g++) {
        setBusy(`Claude analiz ediyor… (grup ${g + 1}/${groups.length})`);
        const images = [];
        for (const p of groups[g].items) {
          const blob = await compressImage(p.file, 900, 0.7);
          images.push({ media_type: 'image/jpeg', data: await blobToBase64(blob) });
        }
        const res = await fetch('/api/analyze', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images,
            note: [note, boat && `Tekne: ${boat}`, groups[g].deck && `Bölüm: ${groups[g].deck}`, location && `Konum: ${location}`].filter(Boolean).join('. '),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Analiz hatası');
        if (!title) title = data.title;
        if (!deck && data.deck) setDeck(data.deck);
        if (data.summary) summaries.push(data.summary);
        (data.findings || []).forEach((f) => findings.push({
          status: 'bekliyor', assignee: '', due: '', ts: new Date().toISOString(),
          photo: groups[g].items[0].idx, ...f,
        }));
      }
      setDraft({ title, summary: summaries.join(' '), findings });
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  function manualDraft() {
    setDraft({ title: '', summary: '', findings: [{ item: '', severity: 'orta', suggestion: '', status: 'bekliyor', photo: null, assignee: '', due: '', ts: new Date().toISOString() }] });
  }
  function setFinding(i, key, val) {
    const f = [...draft.findings];
    f[i] = { ...f[i], [key]: val };
    setDraft({ ...draft, findings: f });
  }

  async function save() {
    const u = getUserFromCookie();
    setError('');
    try {
      const photoData = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(`Fotoğraflar yükleniyor… (${i + 1}/${photos.length})`);
        const blob = await compressImage(photos[i].file, 1600, 0.78);
        const path = `${u}/${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
        if (upErr) throw upErr;
        photoData.push({ url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, deck: photos[i].deck || deck || '' });
      }
      setBusy('Rapor kaydediliyor…');
      const { data: row, error: insErr } = await supabase.from('reports').insert({
        title: draft.title || 'Adsız rapor', summary: draft.summary, findings: draft.findings,
        photos: photoData, owner: u, shared_with: [], status: 'açık', boat, location, deck,
        project_id: projectId || null,
      }).select().single();
      if (insErr) throw insErr;
      notifyUsers(USERS.filter((n) => n !== u),
        '📄 Yeni rapor', `${u} yeni rapor ekledi: ${draft.title || 'Adsız rapor'}`,
        `${window.location.origin}/reports/${row.id}`);
      router.push(`/reports/${row.id}`);
    } catch (e) { setError(e.message); setBusy(''); }
  }

  return (
    <Shell>
      <h1 className="h1">Yeni rapor</h1>
      <p className="muted" style={{ marginTop: 4 }}>Fotoğraf çek veya yükle, her fotoğrafa bölüm ata; Claude bölüm bölüm analiz edip tek rapor çıkarır.</p>

      <datalist id="assignees">{USERS.map((n) => <option key={n} value={n} />)}</datalist>

      <label className="label">Proje (isteğe bağlı)</label>
      <select className="input" value={projectId} onChange={(e) => onProjectSelect(e.target.value)}>
        <option value="">Projesiz</option>
        {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
        <option value="__new__">＋ Yeni proje oluştur…</option>
      </select>

      <label className="label">Varsayılan bölüm (yeni eklenen fotoğraflara uygulanır)</label>
      <select className="input" value={deck} onChange={(e) => setDeck(e.target.value)}>
        <option value="">Seç…</option>
        {DECKS.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
      </select>

      <label className="label">Fotoğraflar ({photos.length}/{MAX_PHOTOS})</label>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={onPick} />
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn secondary" onClick={() => camRef.current.click()}>📷 Kamera</button>
        <button className="btn secondary" onClick={() => galRef.current.click()}>🖼 Galeriden seç</button>
      </div>
      {photos.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
          {photos.map((p, i) => (
            <div key={i} style={{ position: 'relative' }}>
              <img className="photo-preview" style={{ aspectRatio: '1', objectFit: 'cover' }} src={p.url} alt="" />
              <button onClick={() => { URL.revokeObjectURL(photos[i].url); setPhotos(photos.filter((_, j) => j !== i)); }} aria-label="Kaldır"
                style={{ position: 'absolute', top: 3, right: 3, background: 'rgba(0,0,0,0.65)', color: '#fff',
                  border: 'none', borderRadius: 7, width: 22, height: 22, fontSize: 12 }}>✕</button>
              <button onClick={() => setAnnotating(i)} aria-label="İşaretle"
                style={{ position: 'absolute', top: 3, left: 3, background: 'rgba(0,0,0,0.65)', color: '#fff',
                  border: 'none', borderRadius: 7, width: 22, height: 22, fontSize: 12 }}>✏️</button>
              <select value={p.deck} onChange={(e) => setPhotoDeck(i, e.target.value)}
                style={{ position: 'absolute', bottom: 3, left: 3, right: 3, fontSize: 11, padding: '3px 4px',
                  background: 'rgba(0,0,0,0.7)', color: '#fff', border: 'none', borderRadius: 7 }}>
                <option value="">Bölüm?</option>
                {DECKS.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <label className="label">Tekne</label>
          <input className="input" value={boat} onChange={(e) => setBoat(e.target.value)} placeholder="örn. LR-42" />
        </div>
        <div style={{ flex: 1 }}>
          <label className="label">Konum</label>
          <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="örn. Owner Cabin kapısı" />
        </div>
      </div>

      <label className="label">Not (isteğe bağlı)</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Yaz veya mikrofonla söyle…" />
        <button className="btn secondary" onClick={dictate}
          style={{ width: 'auto', padding: '0 16px', borderColor: listening ? 'var(--danger)' : undefined }}>
          {listening ? '⏹' : '🎙'}
        </button>
      </div>
      {listening && <p className="muted" style={{ marginTop: 6 }}>Dinliyorum… konuş, bitince ⏹ tuşuna bas.</p>}

      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        <button className="btn" disabled={!photos.length || !!busy} onClick={analyze}>
          {busy && !draft ? <span className="spinner" /> : '✦ Claude ile analiz et'}
        </button>
        <button className="btn secondary" onClick={manualDraft} disabled={!!busy}>Manuel yaz</button>
      </div>
      {busy && <p className="muted" style={{ marginTop: 10 }}>{busy}</p>}
      {error && <p style={{ color: 'var(--danger)', marginTop: 10, fontSize: 14 }}>{error}</p>}

      {draft && (
        <div className="card" style={{ marginTop: 20 }}>
          <label className="label" style={{ marginTop: 0 }}>Başlık</label>
          <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <label className="label">Özet</label>
          <textarea className="input" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} />
          <label className="label">Bulgular</label>
          {draft.findings.map((f, i) => (
            <div key={i} className="finding">
              <input className="input" style={{ marginBottom: 8 }} value={f.item} placeholder="Sorun" onChange={(e) => setFinding(i, 'item', e.target.value)} />
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <select className="input" value={f.severity} onChange={(e) => setFinding(i, 'severity', e.target.value)}>
                  <option value="düşük">Düşük</option><option value="orta">Orta</option><option value="yüksek">Yüksek</option>
                </select>
                <select className="input" value={f.status || 'bekliyor'} onChange={(e) => setFinding(i, 'status', e.target.value)}>
                  <option value="bekliyor">Bekliyor</option><option value="siparişte">Siparişte</option><option value="çözüldü">Çözüldü</option>
                </select>
              </div>
              <input className="input" value={f.suggestion} placeholder="Öneri" onChange={(e) => setFinding(i, 'suggestion', e.target.value)} />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input className="input" list="assignees" value={f.assignee || ''} placeholder="Sorumlu" onChange={(e) => setFinding(i, 'assignee', e.target.value)} />
                <input className="input" type="date" value={f.due || ''} onChange={(e) => setFinding(i, 'due', e.target.value)} />
              </div>
              {photos.length > 0 && (
                <div className="thumb-pick">
                  {photos.map((p, pi) => (
                    <img key={pi} src={p.url} alt=""
                      className={f.photo === pi ? 'sel' : ''}
                      onClick={() => setFinding(i, 'photo', f.photo === pi ? null : pi)} />
                  ))}
                </div>
              )}
              <button className="btn danger" style={{ width: 'auto', marginTop: 8, padding: '6px 12px', fontSize: 12 }}
                onClick={() => setDraft({ ...draft, findings: draft.findings.filter((_, j) => j !== i) })}>Sil</button>
            </div>
          ))}
          <button className="btn secondary" style={{ marginBottom: 12 }}
            onClick={() => setDraft({ ...draft, findings: [...draft.findings, { item: '', severity: 'orta', suggestion: '', status: 'bekliyor', photo: null, assignee: '', due: '', ts: new Date().toISOString() }] })}>
            ＋ Bulgu ekle
          </button>
          <button className="btn" disabled={!!busy} onClick={save}>
            {busy ? <span className="spinner" /> : 'Raporu kaydet'}
          </button>
        </div>
      )}

      {annotating !== null && (
        <Annotator file={photos[annotating].file}
          onSave={(blob) => { URL.revokeObjectURL(photos[annotating].url); setPhotos(photos.map((p, j) => (j === annotating ? { ...p, file: blob, url: URL.createObjectURL(blob) } : p))); setAnnotating(null); }}
          onClose={() => setAnnotating(null)} />
      )}
    </Shell>
  );
}
