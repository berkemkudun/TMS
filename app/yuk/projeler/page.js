'use client';
import { useEffect, useMemo, useState } from 'react';
import YukShell from '../YukShell';
import { Modal, Field, Alert, Spinner, Empty, Confirm, useToast, tr, wattText } from '../ui';
import {
  listProjects, createProject, deleteProject, duplicateProject, listTemplates, friendlyError,
} from '../../../lib/yuk/store';
import { supabase } from '../../../lib/supabase';
import { getUserFromCookie } from '../../../lib/auth';
import { computeProject } from '../../../lib/yuk/model';

const STATUS = [
  { v: 'devam', l: 'Devam ediyor', c: '' },
  { v: 'tamamlandı', l: 'Tamamlandı', c: 'ok' },
  { v: 'arşiv', l: 'Arşiv', c: 'mu' },
];

export default function ProjectsPage() {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({});
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [neu, setNeu] = useState(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const toast = useToast();

  async function load() {
    setLoading(true); setErr('');
    try {
      const [ps, ts] = await Promise.all([listProjects(), listTemplates().catch(() => [])]);
      setRows(ps); setTemplates(ts);

      // Tüm projelerin satırlarını tek sorguda çekip özet çıkar
      const { data: items } = await supabase
        .from('load_project_items').select('project_id, room_id, qty, snapshot');
      const { data: rooms } = await supabase
        .from('load_project_rooms').select('id, project_id, name, sort_order');
      const s = {};
      for (const p of ps) {
        const pr = (rooms || []).filter((r) => r.project_id === p.id);
        const pi = (items || []).filter((i) => i.project_id === p.id);
        s[p.id] = computeProject(pr, pi).totals;
      }
      setStats(s);
    } catch (e) {
      setErr(friendlyError(e, 'Projeler yüklenemedi'));
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return rows.filter((p) => {
      if (status && p.status !== status) return false;
      if (!s) return true;
      return [p.name, p.client, p.boat, p.project_code].filter(Boolean)
        .join(' ').toLocaleLowerCase('tr').includes(s);
    });
  }, [rows, q, status]);

  async function create() {
    if (!neu?.name?.trim()) return;
    setSaving(true);
    try {
      const p = await createProject({
        name: neu.name.trim(), client: neu.client?.trim() || '', boat: neu.boat?.trim() || '',
        project_code: neu.project_code?.trim() || '', description: neu.description?.trim() || '',
        template_id: neu.template_id || null, sheet_title: neu.sheet_title?.trim() || '',
        owner: getUserFromCookie() || '',
      });
      window.location.href = `/yuk/projeler/${p.id}`;
    } catch (e) {
      toast.show(friendlyError(e, 'Proje oluşturulamadı'), 'er');
      setSaving(false);
    }
  }

  return (
    <YukShell
      title="Projeler"
      subtitle={`${rows.length} proje`}
      actions={<button className="yk-btn" onClick={() => setNeu({ name: '', template_id: templates.find((t) => t.is_default)?.id || '' })}>
        + Yeni proje
      </button>}
    >
      <Alert kind="er">{err}</Alert>

      <div className="yk-card" style={{ marginBottom: 14 }}>
        <div className="yk-row">
          <input className="yk-in" style={{ flex: '2 1 240px' }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Ara: proje adı, müşteri, tekne, kod…" />
          <select className="yk-sel" style={{ flex: '1 1 160px' }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tüm durumlar</option>
            {STATUS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="yk-empty"><Spinner /></div>
      ) : !filtered.length ? (
        <div className="yk-card">
          <Empty icon="📁" title={rows.length ? 'Eşleşen proje yok' : 'Henüz proje yok'}
            action={<button className="yk-btn" onClick={() => setNeu({ name: '' })}>+ İlk projeyi oluştur</button>}>
            Proje açın, mahalleri ekleyin, kütüphaneden cihaz seçip adet girin — Excel’i tek tıkla alın.
          </Empty>
        </div>
      ) : (
        <div className="yk-tw">
          <table className="yk-t">
            <thead>
              <tr>
                <th>Proje</th><th>Müşteri / tekne</th><th>Durum</th>
                <th className="num">Mahal</th><th className="num">Cihaz</th>
                <th className="num">Toplam güç</th><th className="num">Toplam akım</th>
                <th style={{ width: 150 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const t = stats[p.id] || {};
                const st = STATUS.find((s) => s.v === p.status) || STATUS[0];
                return (
                  <tr key={p.id} style={{ cursor: 'pointer' }}
                    onClick={() => { window.location.href = `/yuk/projeler/${p.id}`; }}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{p.name}</div>
                      {p.project_code && <div className="yk-hint">{p.project_code}</div>}
                    </td>
                    <td style={{ color: 'var(--yk-muted)' }}>
                      {[p.client, p.boat].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td><span className={'yk-b ' + st.c}>{st.l}</span></td>
                    <td className="num">{t.rooms ?? 0}</td>
                    <td className="num">{t.qty ?? 0}</td>
                    <td className="num">{t.watt ? wattText(t.watt) : '—'}</td>
                    <td className="num">{t.amp ? tr(t.amp, 2) + ' A' : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button className="yk-btn gh sm" onClick={async () => {
                        try {
                          const c = await duplicateProject(p.id);
                          toast.show('Proje kopyalandı.');
                          window.location.href = `/yuk/projeler/${c.id}`;
                        } catch (e) { toast.show(friendlyError(e, 'Kopyalanamadı'), 'er'); }
                      }}>Kopyala</button>{' '}
                      <button className="yk-btn dg sm" onClick={() => setDel(p)}>Sil</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!neu} title="Yeni proje" onClose={() => setNeu(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setNeu(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!neu?.name?.trim() || saving} onClick={create}>
            {saving ? <><Spinner /> Oluşturuluyor…</> : 'Oluştur ve aç'}
          </button>
        </>}>
        <Field label="Proje adı *">
          <input className="yk-in" autoFocus value={neu?.name || ''}
            onChange={(e) => setNeu((s) => ({ ...s, name: e.target.value }))} placeholder="KANDO 110" />
        </Field>
        <div className="yk-row">
          <Field label="Müşteri / tersane" style={{ flex: 1 }}>
            <input className="yk-in" value={neu?.client || ''}
              onChange={(e) => setNeu((s) => ({ ...s, client: e.target.value }))} />
          </Field>
          <Field label="Tekne / yapı" style={{ flex: 1 }}>
            <input className="yk-in" value={neu?.boat || ''}
              onChange={(e) => setNeu((s) => ({ ...s, boat: e.target.value }))} />
          </Field>
          <Field label="Proje kodu" style={{ flex: 1 }}>
            <input className="yk-in" value={neu?.project_code || ''}
              onChange={(e) => setNeu((s) => ({ ...s, project_code: e.target.value }))} />
          </Field>
        </div>
        <Field label="Excel şablonu" hint="Boş bırakılırsa varsayılan şablon kullanılır.">
          <select className="yk-sel" value={neu?.template_id || ''}
            onChange={(e) => setNeu((s) => ({ ...s, template_id: e.target.value }))}>
            <option value="">Varsayılan şablon</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_default ? ' (varsayılan)' : ''}</option>)}
          </select>
        </Field>
        <Field label="Açıklama">
          <textarea className="yk-ta" style={{ minHeight: 60 }} value={neu?.description || ''}
            onChange={(e) => setNeu((s) => ({ ...s, description: e.target.value }))} />
        </Field>
      </Modal>

      <Confirm open={!!del} danger title="Proje silinsin mi?"
        body={<><b>{del?.name}</b> projesi, tüm mahalleri ve cihaz satırlarıyla birlikte kalıcı olarak silinecek.
          Cihaz kütüphaneniz etkilenmez.</>}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          try { await deleteProject(del.id); setDel(null); load(); toast.show('Proje silindi.'); }
          catch (e) { toast.show(friendlyError(e), 'er'); }
        }} />
      {toast.node}
    </YukShell>
  );
}
