'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell from '../../components/Shell';
import { supabase, USERS } from '../../../lib/supabase';
import { getUserFromCookie } from '../../../lib/auth';
import { notifyUsers } from '../../../lib/notify';

export default function NewMessage() {
  const router = useRouter();
  const u = typeof document !== 'undefined' ? getUserFromCookie() : null;
  const [draftId, setDraftId] = useState(null);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Taslak düzenleme: /messages/new?draft=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('draft');
    if (!id) return;
    supabase.from('messages').select('*').eq('id', id).single().then(({ data }) => {
      if (!data) return;
      setDraftId(data.id);
      setTo(data.to_user || '');
      setSubject(data.subject || '');
      setBody(data.body || '');
    });
  }, []);

  async function assist() {
    setBusy('claude'); setError('');
    try {
      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction, draft: body, context: subject ? `Konu: ${subject}` : '' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setBody(data.text);
    } catch (e) { setError(e.message); }
    setBusy('');
  }

  async function saveDraft() {
    setBusy('draft'); setError(''); setInfo('');
    const row = { from_user: u, to_user: to || u, subject, body, read: false, draft: true };
    const { error: e } = draftId
      ? await supabase.from('messages').update(row).eq('id', draftId)
      : await supabase.from('messages').insert(row).select().single().then((res) => {
          if (res.data) setDraftId(res.data.id);
          return res;
        });
    setBusy('');
    if (e) { setError(e.message); return; }
    setInfo('Taslak kaydedildi ✓');
    setTimeout(() => setInfo(''), 2000);
  }

  async function send() {
    setBusy('send'); setError('');
    const row = { from_user: u, to_user: to, subject, body, read: false, draft: false, created_at: new Date().toISOString() };
    const { error: e } = draftId
      ? await supabase.from('messages').update(row).eq('id', draftId)
      : await supabase.from('messages').insert(row);
    if (e) { setError(e.message); setBusy(''); return; }
    notifyUsers([to], '✉️ Yeni mesaj', `${u}: ${subject}`, `${window.location.origin}/messages`);
    router.push('/messages');
  }

  return (
    <Shell>
      <h1 className="h1">{draftId ? 'Taslağı düzenle' : 'Yeni mesaj'}</h1>
      <label className="label">Kime</label>
      <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Seç…</option>
        {USERS.filter((n) => n !== u).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <label className="label">Konu</label>
      <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="örn. Owner Cabin kapı kulbu" />
      <label className="label">Mesaj</label>
      <textarea className="input" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Mesajını yaz veya aşağıdan Claude'a yazdır…" />

      <div className="card" style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>✦ Claude yardımcısı</div>
        <input className="input" value={instruction} onChange={(e) => setInstruction(e.target.value)}
          placeholder="örn. ADY'ye malzeme siparişini hatırlatan kibar bir mesaj yaz" />
        <button className="btn secondary" style={{ marginTop: 10 }} disabled={!instruction || busy === 'claude'} onClick={assist}>
          {busy === 'claude' ? <span className="spinner" /> : 'Taslak oluştur / düzelt'}
        </button>
      </div>

      {error && <p style={{ color: 'var(--danger)', marginTop: 10, fontSize: 14 }}>{error}</p>}
      {info && <p style={{ color: 'var(--ok)', marginTop: 10, fontSize: 14 }}>{info}</p>}
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        <button className="btn" disabled={!to || !subject || !body || !!busy} onClick={send}>
          {busy === 'send' ? <span className="spinner" /> : 'Gönder'}
        </button>
        <button className="btn secondary" style={{ width: 'auto' }} disabled={(!subject && !body) || !!busy} onClick={saveDraft}>
          {busy === 'draft' ? <span className="spinner" /> : '💾 Taslak kaydet'}
        </button>
      </div>
    </Shell>
  );
}
