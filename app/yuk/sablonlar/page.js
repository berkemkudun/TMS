'use client';
import { useEffect, useRef, useState } from 'react';
import YukShell from '../YukShell';
import TemplatePreview, { SAMPLE_ROWS } from './TemplatePreview';
import { Modal, Field, Alert, Spinner, Empty, Confirm, useToast } from '../ui';
import {
  listTemplates, createTemplate, updateTemplate, deleteTemplate, setDefaultTemplate, friendlyError,
} from '../../../lib/yuk/store';
import { ROLES, defaultSpec, fillToCss, specKind } from '../../../lib/yuk/excelSpec';
import { quoteSpec } from '../../../lib/yuk/excelQuote';

export default function TemplatesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);      // { name, spec, source_filename, id? }
  const [del, setDel] = useState(null);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);
  const toast = useToast();

  async function load() {
    setLoading(true); setErr('');
    try { setRows(await listTemplates()); }
    catch (e) { setErr(friendlyError(e, 'Şablonlar yüklenemedi')); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true); setErr('');
    try {
      const fd = new FormData();
      fd.append('file', f);
      const res = await fetch('/api/yuk/template-analyze', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Dosya okunamadı');
      setDraft({
        name: j.spec.name || f.name.replace(/\.[^.]+$/, ''),
        source_filename: f.name,
        spec: j.spec,
        kind: specKind(j.spec),
      });
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function addStandard(kind = 'yuk') {
    const spec = kind === 'teklif' ? quoteSpec() : defaultSpec();
    setDraft({ name: spec.name, source_filename: '(uygulama ile gelen)', spec, kind });
  }

  async function saveDraft() {
    setBusy(true);
    try {
      const kind = draft.kind || specKind(draft.spec);
      const payload = {
        name: draft.name.trim() || 'Şablon',
        source_filename: draft.source_filename || '',
        spec: draft.spec,
        kind,
      };
      if (draft.id) {
        await updateTemplate(draft.id, payload);
        toast.show('Şablon güncellendi.');
      } else {
        const sameKind = rows.filter((t) => (t.kind || 'yuk') === kind);
        const created = await createTemplate({ ...payload, is_default: sameKind.length === 0 });
        if (sameKind.length === 0) await setDefaultTemplate(created.id, kind);
        toast.show('Şablon kaydedildi.');
      }
      setDraft(null); load();
    } catch (e) { toast.show(friendlyError(e, 'Kaydedilemedi'), 'er'); }
    finally { setBusy(false); }
  }

  const setCol = (i, patch) => setDraft((s) => ({
    ...s,
    spec: { ...s.spec, columns: s.spec.columns.map((c, j) => (j === i ? { ...c, ...patch } : c)) },
  }));
  const setOpt = (k, v) => setDraft((s) => ({
    ...s, spec: { ...s.spec, options: { ...s.spec.options, [k]: v } },
  }));

  return (
    <YukShell
      title="Excel Şablonları"
      subtitle="Kendi standart Excel dosyanızı yükleyin; yeni projeler aynı biçimde üretilsin"
      actions={<>
        <input ref={fileRef} type="file" accept=".xlsx,.xlsm" onChange={onFile} style={{ display: 'none' }} />
        <button className="yk-btn gh" onClick={() => addStandard('yuk')}>Standart yük listesi</button>
        <button className="yk-btn gh" onClick={() => addStandard('teklif')}>Standart teklif formu</button>
        <button className="yk-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <><Spinner /> Okunuyor…</> : '⬆ Örnek Excel yükle'}
        </button>
      </>}
    >
      <Alert kind="er">{err}</Alert>

      <div className="yk-alert">
        Yüklediğiniz dosyadan <b>sayfa adı, sütun başlıkları ve genişlikleri, hücre renkleri,
        yazı tipleri, kenarlıklar, satır yükseklikleri, dondurma/filtre ve sayfa yapısı</b> okunur.
        Yeni projelerin Excel’i bu biçimle üretilir; fotoğraflar fotoğraf sütununa gömülür,
        adet sütununa canlı <span className="yk-mono">SUM</span> formülü yazılır.
      </div>

      {loading ? (
        <div className="yk-empty"><Spinner /></div>
      ) : !rows.length ? (
        <div className="yk-card">
          <Empty icon="📊" title="Henüz şablon yok"
            action={<>
              <button className="yk-btn" onClick={() => fileRef.current?.click()}>⬆ Örnek Excel yükle</button>{' '}
              <button className="yk-btn gh" onClick={() => addStandard('yuk')}>Standart yük listesi</button>
        <button className="yk-btn gh" onClick={() => addStandard('teklif')}>Standart teklif formu</button>
            </>}>
            Mevcut projelerinizden birinin Excel dosyasını yükleyin — biçimi öğrenip aynısını üretelim.
            Şablon eklemezseniz uygulama TMS standart biçimini kullanır.
          </Empty>
        </div>
      ) : (
        <div className="yk-grid yk-g2">
          {rows.map((t) => (
            <div className="yk-card" key={t.id}>
              <div className="yk-card-h">
                {t.name}
                <span className="yk-b mu">{(t.kind || 'yuk') === 'teklif' ? 'Teklif' : 'Yük listesi'}</span>
                {t.is_default && <span className="yk-b ok">Varsayılan</span>}
                <span className="grow" />
              </div>
              <div className="yk-hint" style={{ marginBottom: 10 }}>
                <div>Kaynak: {t.source_filename || '—'}</div>
                <div>Sayfa: <b>{t.spec?.sheetName}</b> · {t.spec?.columns?.length || 0} sütun</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  Grup renkleri:
                  {(t.spec?.groupFills || []).length
                    ? (t.spec.groupFills).map((f, i) =>
                        <span key={i} className="yk-sw" style={{ background: fillToCss(f) || '#fff' }} />)
                    : <span>yok</span>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                <button className="yk-btn gh sm" onClick={() => setPreview(t)}>Önizle</button>
                <button className="yk-btn gh sm" onClick={() => setDraft({ ...t })}>Sütunları düzenle</button>
                {!t.is_default && (
                  <button className="yk-btn gh sm" onClick={async () => {
                    try { await setDefaultTemplate(t.id, t.kind || 'yuk'); load(); toast.show('Varsayılan şablon değişti.'); }
                    catch (e) { toast.show(friendlyError(e), 'er'); }
                  }}>Varsayılan yap</button>
                )}
                <button className="yk-btn dg sm" onClick={() => setDel(t)}>Sil</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Şablon düzenleme / onaylama */}
      <Modal open={!!draft} wide
        title={draft?.id ? `Şablonu düzenle — ${draft.name}` : 'Okunan biçimi onaylayın'}
        onClose={() => setDraft(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setDraft(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={busy} onClick={saveDraft}>
            {busy ? <Spinner /> : (draft?.id ? 'Değişiklikleri kaydet' : 'Şablonu kaydet')}
          </button>
        </>}>
        {draft && (
          <>
            <div className="yk-row">
              <Field label="Şablon adı" style={{ flex: 2 }}>
                <input className="yk-in" value={draft.name}
                  onChange={(e) => setDraft((s) => ({ ...s, name: e.target.value }))} />
              </Field>
              <Field label="Excel sayfa adı" style={{ flex: 2 }}>
                <input className="yk-in" value={draft.spec.sheetName || ''}
                  onChange={(e) => setDraft((s) => ({ ...s, spec: { ...s.spec, sheetName: e.target.value } }))} />
              </Field>
            </div>

            {draft.spec.stats && (
              <div className="yk-hint" style={{ marginBottom: 12 }}>
                Okunan dosya: {draft.spec.stats.columns} sütun · başlık {draft.spec.stats.headerRow}. satırda ·
                {' '}{draft.spec.stats.bodyRowsSeen} örnek satır · {draft.spec.stats.images} görsel.
              </div>
            )}

            <div className="yk-lbl">Sütun eşlemesi</div>
            <div className="yk-hint" style={{ marginBottom: 8 }}>
              Her sütunun hangi bilgiyi taşıyacağını seçin. Başlıklardan otomatik tahmin edildi;
              yanlış olanı değiştirebilirsiniz.
            </div>
            <div className="yk-tw" style={{ marginBottom: 16 }}>
              <table className="yk-t">
                <thead>
                  <tr><th style={{ width: 40 }}>#</th><th>Başlık</th><th style={{ width: 210 }}>İçerik</th>
                    <th style={{ width: 90 }} className="num">Genişlik</th><th style={{ width: 150 }}>Dolgu</th></tr>
                </thead>
                <tbody>
                  {draft.spec.columns.map((c, i) => (
                    <tr key={i}>
                      <td className="ctr yk-mono">{String.fromCharCode(65 + (c.index % 26))}</td>
                      <td>
                        <input className="yk-in" style={{ padding: '5px 8px' }} value={c.header || ''}
                          onChange={(e) => setCol(i, { header: e.target.value })} />
                      </td>
                      <td>
                        <select className="yk-sel" style={{ padding: '5px 8px' }} value={c.role}
                          onChange={(e) => setCol(i, { role: e.target.value })}>
                          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </td>
                      <td className="num">
                        <input className="yk-in" style={{ padding: '5px 8px', textAlign: 'right' }}
                          value={c.width ?? ''} inputMode="decimal"
                          onChange={(e) => setCol(i, { width: e.target.value === '' ? null : Number(e.target.value) })} />
                      </td>
                      <td>
                        <span className="yk-sw" style={{
                          background: c.fillMode === 'fixed' ? (fillToCss(c.fixedFill) || '#fff')
                            : c.fillMode === 'group' ? (fillToCss((draft.spec.groupFills || [])[0]) || '#fff') : '#fff',
                        }} />
                        <span className="yk-hint">
                          {c.fillMode === 'group' ? 'mahale göre' : c.fillMode === 'fixed' ? 'sabit' : 'yok'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="yk-lbl">Seçenekler</div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
              {[
                ['freezeHeader', 'Başlık satırını dondur'],
                ['autoFilter', 'Otomatik filtre'],
                ['showGridLines', 'Kılavuz çizgileri'],
                ['mergeLocation', 'Aynı mahal hücrelerini birleştir'],
                ['totalsRow', 'TOPLAM satırı (SUM formülü)'],
                ['extraSheets', 'Mahal / cihaz özet sayfaları'],
              ].map(([k, l]) => (
                <label key={k} className="yk-hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" checked={draft.spec.options?.[k] !== false}
                    onChange={(e) => setOpt(k, e.target.checked)} />
                  {l}
                </label>
              ))}
            </div>

            <div className="yk-lbl">Önizleme</div>
            <TemplatePreview spec={draft.spec} rows={SAMPLE_ROWS} title="ÖRNEK PROJE" />
          </>
        )}
      </Modal>

      <Modal open={!!preview} wide title={`Önizleme — ${preview?.name || ''}`} onClose={() => setPreview(null)}>
        {preview && <TemplatePreview spec={preview.spec} rows={SAMPLE_ROWS} title={preview.name} />}
      </Modal>

      <Confirm open={!!del} danger title="Şablon silinsin mi?"
        body={<><b>{del?.name}</b> silinecek. Bu şablonu kullanan projeler varsayılan şablona döner.</>}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          try { await deleteTemplate(del.id); setDel(null); load(); toast.show('Şablon silindi.'); }
          catch (e) { toast.show(friendlyError(e), 'er'); }
        }} />
      {toast.node}
    </YukShell>
  );
}
