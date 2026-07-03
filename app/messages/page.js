'use client';
import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { supabase } from '../../lib/supabase';
import { getUserFromCookie } from '../../lib/auth';

export default function Messages() {
  const [msgs, setMsgs] = useState([]);
  const [tab, setTab] = useState('gelen');
  const [open, setOpen] = useState(null);
  const u = typeof document !== 'undefined' ? getUserFromCookie() : null;

  async function load() {
    const user = getUserFromCookie();
    const { data } = await supabase
      .from('messages')
      .select('*')
      .or(`to_user.eq.${user},from_user.eq.${user}`)
      .order('created_at', { ascending: false });
    setMsgs((data || []).filter((m) => !(m.deleted_by || []).includes(user)));
  }
  useEffect(() => { load(); }, []);

  async function openMsg(m) {
    setOpen(open === m.id ? null : m.id);
    if (m.to_user === u && !m.read && !m.draft) {
      await supabase.from('messages').update({ read: true }).eq('id', m.id);
      load();
    }
  }

  async function toggleRead(m, e) {
    e.stopPropagation();
    await supabase.from('messages').update({ read: !m.read }).eq('id', m.id);
    load();
  }

  async function remove(m, e) {
    e.stopPropagation();
    if (!confirm(m.draft ? 'Taslak silinsin mi?' : 'Mesaj silinsin mi? (Sadece senin kutundan silinir)')) return;
    if (m.draft) {
      await supabase.from('messages').delete().eq('id', m.id);
    } else {
      const del = [...new Set([...(m.deleted_by || []), u])];
      // İki taraf da sildiyse tamamen kaldır
      if (del.includes(m.from_user) && del.includes(m.to_user)) {
        await supabase.from('messages').delete().eq('id', m.id);
      } else {
        await supabase.from('messages').update({ deleted_by: del }).eq('id', m.id);
      }
    }
    if (open === m.id) setOpen(null);
    load();
  }

  const shown = msgs.filter((m) =>
    tab === 'gelen' ? m.to_user === u && !m.draft
    : tab === 'giden' ? m.from_user === u && !m.draft
    : m.from_user === u && m.draft
  );

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 className="h1">Mesajlar</h1>
        <a href="/messages/new" className="btn" style={{ width: 'auto', padding: '9px 16px', fontSize: 14 }}>＋ Yeni</a>
      </div>
      <div style={{ display: 'flex', gap: 8, margin: '14px 0', flexWrap: 'wrap' }}>
        {[['gelen', 'Gelen kutusu'], ['giden', 'Gönderilen'], ['taslak', 'Taslaklar']].map(([t, label]) => (
          <button key={t} className="btn secondary"
            style={{ width: 'auto', padding: '8px 14px', fontSize: 13, opacity: tab === t ? 1 : 0.55 }}
            onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <div className="card muted">{tab === 'taslak' ? 'Taslak yok.' : 'Mesaj yok.'}</div>}
      {shown.map((m) => (
        <div key={m.id} className="list-item"
          onClick={() => (m.draft ? (window.location.href = `/messages/new?draft=${m.id}`) : openMsg(m))}
          style={{ cursor: 'pointer' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="avatar" style={{ width: 36, height: 36, fontSize: 14 }}>
              {(tab === 'gelen' ? m.from_user : m.to_user || '?')[0]}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>
                  {tab === 'gelen' ? m.from_user : m.to_user ? `→ ${m.to_user}` : '(alıcı seçilmedi)'}
                </strong>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {m.draft && <span className="badge">Taslak</span>}
                  {tab === 'gelen' && !m.read && <span className="badge">Yeni</span>}
                  {tab === 'gelen' && (
                    <button onClick={(e) => toggleRead(m, e)} title={m.read ? 'Okunmadı işaretle' : 'Okundu işaretle'}
                      style={{ background: 'none', border: 'none', fontSize: 15, padding: 4, color: 'var(--muted)' }}>
                      {m.read ? '📩' : '📖'}
                    </button>
                  )}
                  <button onClick={(e) => remove(m, e)} title="Sil"
                    style={{ background: 'none', border: 'none', fontSize: 15, padding: 4, color: 'var(--danger)' }}>
                    🗑
                  </button>
                </span>
              </div>
              <div style={{ fontWeight: 600, fontSize: 14, marginTop: 2 }}>{m.subject || '(konu yok)'}</div>
              <div className="muted" style={{ marginTop: 2 }}>{new Date(m.created_at).toLocaleString('tr-TR')}</div>
            </div>
          </div>
          {open === m.id && !m.draft && (
            <p style={{ marginTop: 12, fontSize: 14.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              {m.body}
            </p>
          )}
        </div>
      ))}
    </Shell>
  );
}
