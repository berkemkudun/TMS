'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import YukShell from '../../YukShell';
import DevicePicker from './DevicePicker';
import TemplatePreview from '../../sablonlar/TemplatePreview';
import { Modal, Field, Alert, Spinner, Empty, Confirm, useToast, tr, wattText } from '../../ui';
import {
  getProject, updateProject, listRooms, createRoom, updateRoom, deleteRoom,
  listItems, addItem, updateItem, deleteItem, refreshItemSnapshot,
  listDevices, listLocations, listTemplates, addServiceItem, getCompany, friendlyError,
} from '../../../../lib/yuk/store';
import {
  computeProject, computeQuote, snapshotDiff, FIELD_LABELS, dimensionsText, supplyText, loadText,
  devicePowerW, isPassive, deviceTitle, money, CURRENCIES, unitPriceOf, num,
} from '../../../../lib/yuk/model';
import { defaultSpec } from '../../../../lib/yuk/excelSpec';

export default function ProjectDetail() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [items, setItems] = useState([]);
  const [devices, setDevices] = useState([]);
  const [locations, setLocations] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('mahal');

  const [picker, setPicker] = useState(null);       // {roomId}
  const [pickBusy, setPickBusy] = useState(false);
  const [roomModal, setRoomModal] = useState(null);
  const [roomBulk, setRoomBulk] = useState(false);
  const [pickedLocs, setPickedLocs] = useState([]);
  const [editProject, setEditProject] = useState(null);
  const [delRoom, setDelRoom] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [detail, setDetail] = useState(null);
  const [quoteSettings, setQuoteSettings] = useState(null);
  const [serviceModal, setServiceModal] = useState(null);
  const [company, setCompany] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const [p, r, i, d, l, t, co] = await Promise.all([
        getProject(id), listRooms(id), listItems(id),
        listDevices(true).catch(() => []),
        listLocations().catch(() => []),
        listTemplates().catch(() => []),
        getCompany().catch(() => null),
      ]);
      setProject(p); setRooms(r); setItems(i); setDevices(d); setLocations(l); setTemplates(t);
      setCompany(co);
    } catch (e) {
      setErr(friendlyError(e, 'Proje yüklenemedi'));
    } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const { byRoom, byDevice, totals } = useMemo(
    () => computeProject(rooms, items), [rooms, items]
  );

  const quote = useMemo(() => computeQuote(rooms, items, {
    markup: project?.markup, vatRate: project?.vat_rate,
    currency: project?.currency || 'EUR', fxRate: project?.fx_rate,
  }), [rooms, items, project]);

  const deviceMap = useMemo(() => {
    const m = new Map();
    for (const d of devices) m.set(d.id, d);
    return m;
  }, [devices]);

  /** Kütüphanede değişmiş cihazlara ait satırlar. */
  const stale = useMemo(() => {
    const out = new Map();
    for (const it of items) {
      const cur = it.device_id ? deviceMap.get(it.device_id) : null;
      if (!cur) continue;
      const diff = snapshotDiff(it.snapshot, cur);
      if (diff.length) out.set(it.id, { diff, device: cur });
    }
    return out;
  }, [items, deviceMap]);

  const spec = useMemo(() => {
    const t = templates.find((x) => x.id === project?.template_id)
      || templates.find((x) => x.is_default);
    return t?.spec || defaultSpec();
  }, [templates, project]);

  /* ── işlemler ───────────────────────────────────────── */

  async function addRooms(names) {
    const clean = names.map((n) => n.trim()).filter(Boolean);
    if (!clean.length) return;
    try {
      let order = rooms.length;
      for (const n of clean) {
        await createRoom({ project_id: id, name: n, sort_order: order++ });
      }
      setRoomModal(null); setRoomBulk(false); setPickedLocs([]);
      await load();
      toast.show(clean.length > 1 ? `${clean.length} mahal eklendi.` : 'Mahal eklendi.');
    } catch (e) { toast.show(friendlyError(e, 'Mahal eklenemedi'), 'er'); }
  }

  async function onAddDevices(roomId, entries) {
    setPickBusy(true);
    try {
      let order = items.filter((i) => i.room_id === roomId).length;
      for (const { device, qty } of entries) {
        const existing = items.find((i) => i.room_id === roomId && i.device_id === device.id);
        if (existing) {
          await updateItem(existing.id, { qty: Number(existing.qty) + qty });
        } else {
          await addItem({ projectId: id, roomId, device, qty, sortOrder: order++ });
        }
      }
      setPicker(null);
      await load();
      toast.show(`${entries.length} cihaz eklendi.`);
    } catch (e) {
      toast.show(friendlyError(e, 'Cihaz eklenemedi'), 'er');
    } finally { setPickBusy(false); }
  }

  async function setQty(item, qty) {
    const q = Math.max(0, Number(qty) || 0);
    setItems((s) => s.map((i) => (i.id === item.id ? { ...i, qty: q } : i)));
    try { await updateItem(item.id, { qty: q }); }
    catch (e) { toast.show(friendlyError(e), 'er'); load(); }
  }

  async function removeItem(item) {
    setItems((s) => s.filter((i) => i.id !== item.id));
    try { await deleteItem(item.id); }
    catch (e) { toast.show(friendlyError(e), 'er'); load(); }
  }

  async function moveItem(item, roomId) {
    try { await updateItem(item.id, { room_id: roomId }); await load(); }
    catch (e) { toast.show(friendlyError(e), 'er'); }
  }

  async function refreshOne(item) {
    const cur = deviceMap.get(item.device_id);
    if (!cur) return;
    try {
      await refreshItemSnapshot(item.id, cur);
      await load();
      toast.show('Satır kütüphanedeki güncel bilgilerle tazelendi.');
    } catch (e) { toast.show(friendlyError(e), 'er'); }
  }

  async function refreshAll() {
    try {
      for (const [itemId, info] of stale) await refreshItemSnapshot(itemId, info.device);
      await load();
      toast.show(`${stale.size} satır tazelendi.`);
    } catch (e) { toast.show(friendlyError(e), 'er'); }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const res = await fetch('/api/yuk/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: id }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Excel üretilemedi');
      }
      const uyari = res.headers.get('X-Yuk-Uyari');
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const m = cd.match(/filename="?([^"]+)"?/);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = m?.[1] || 'yuk-listesi.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast.show(uyari ? `Excel indirildi — ${uyari}.` : 'Excel indirildi.', uyari ? 'er' : 'ok');
    } catch (e) {
      toast.show(e.message, 'er');
    } finally { setExporting(false); }
  }

  async function exportQuote(showInternal) {
    setQuoting(true);
    try {
      const res = await fetch('/api/yuk/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: id, showInternal: !!showInternal }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Teklif üretilemedi');
      }
      const uyari = res.headers.get('X-Yuk-Uyari');
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const m = cd.match(/filename="?([^"]+)"?/);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = m?.[1] || 'teklif.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast.show(uyari ? `Teklif indirildi — ${uyari}.` : 'Teklif indirildi.', uyari ? 'er' : 'ok');
    } catch (e) {
      toast.show(e.message, 'er');
    } finally { setQuoting(false); }
  }

  async function saveQuoteSettings() {
    try {
      const q = quoteSettings;
      await updateProject(id, {
        customer_title: q.customer_title || '', project_address: q.project_address || '',
        quote_no: q.quote_no || '', quote_date: q.quote_date || null,
        currency: q.currency || 'EUR',
        vat_rate: q.vat_rate === '' || q.vat_rate === null ? 0 : Number(q.vat_rate) / 100,
        markup: q.markup === '' || q.markup === null ? 0 : Number(q.markup) / 100,
        fx_rate: q.fx_rate === '' || q.fx_rate === null ? null : Number(String(q.fx_rate).replace(',', '.')),
        payment_terms: q.payment_terms || '', quote_notes: q.quote_notes || '',
      });
      setQuoteSettings(null); await load();
      toast.show('Teklif ayarları kaydedildi.');
    } catch (e) { toast.show(friendlyError(e, 'Kaydedilemedi'), 'er'); }
  }

  /** Satırın birim fiyatını değiştirir (kütüphaneye dokunmaz). */
  async function setPrice(item, value) {
    const v = value === '' ? null : Number(String(value).replace(',', '.'));
    setItems((s) => s.map((i) => (i.id === item.id ? { ...i, unit_price: v } : i)));
    try { await updateItem(item.id, { unit_price: Number.isFinite(v) ? v : null }); }
    catch (e) { toast.show(friendlyError(e), 'er'); load(); }
  }

  async function addService() {
    const m = serviceModal;
    if (!m?.title?.trim() || !m.roomId) return;
    try {
      await addServiceItem({
        projectId: id, roomId: m.roomId,
        title: m.title.trim(), description: m.description || '',
        category: m.category || 'Hizmet',
        qty: Number(m.qty) || 1,
        price: m.price === '' || m.price === undefined ? null : Number(String(m.price).replace(',', '.')),
        cost: m.cost === '' || m.cost === undefined ? null : Number(String(m.cost).replace(',', '.')),
        currency: project?.currency || 'EUR',
        sortOrder: items.filter((i) => i.room_id === m.roomId).length,
      });
      setServiceModal(null); await load();
      toast.show('Hizmet kalemi eklendi.');
    } catch (e) { toast.show(friendlyError(e, 'Eklenemedi'), 'er'); }
  }

  async function saveProject() {
    try {
      await updateProject(id, {
        name: editProject.name.trim(), client: editProject.client || '', boat: editProject.boat || '',
        project_code: editProject.project_code || '', description: editProject.description || '',
        status: editProject.status || 'devam', template_id: editProject.template_id || null,
        sheet_title: editProject.sheet_title || '',
      });
      setEditProject(null); await load();
      toast.show('Proje bilgileri güncellendi.');
    } catch (e) { toast.show(friendlyError(e, 'Kaydedilemedi'), 'er'); }
  }

  /* ── görünüm ────────────────────────────────────────── */

  if (loading) {
    return <YukShell title="Proje"><div className="yk-empty"><Spinner /></div></YukShell>;
  }
  if (err || !project) {
    return (
      <YukShell title="Proje">
        <Alert kind="er">{err || 'Proje bulunamadı.'}</Alert>
        <a className="yk-btn gh" href="/yuk/projeler">← Projelere dön</a>
      </YukShell>
    );
  }

  const previewRows = byRoom.flatMap((g, gi) =>
    g.lines.map((l, li) => ({
      _g: gi,
      location: g.room.name, brand: l.snap.brand, model: l.snap.model, name: l.snap.name,
      category: l.snap.category, qty: l.qty, dimensions: dimensionsText(l.snap),
      supply: supplyText(l.snap), load: loadText(l.snap), index: li + 1,
    }))
  );

  return (
    <YukShell
      title={project.name}
      subtitle={[project.client, project.boat, project.project_code].filter(Boolean).join(' · ') || 'Yük listesi'}
      actions={<>
        <a className="yk-btn gh" href="/yuk/projeler">← Projeler</a>
        <button className="yk-btn gh" onClick={() => setEditProject({ ...project })}>Düzenle</button>
        <button className="yk-btn gh" disabled={exporting || !items.length} onClick={exportExcel}>
          {exporting ? <><Spinner /> …</> : '⬇ Yük listesi'}
        </button>
        <button className="yk-btn" disabled={quoting || !items.length} onClick={() => exportQuote(false)}>
          {quoting ? <><Spinner /> Hazırlanıyor…</> : '⬇ Teklif formu'}
        </button>
      </>}
    >
      {!!stale.size && (
        <div className="yk-alert wn" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ flex: 1 }}>
            <b>{stale.size} satırın</b> cihazı kütüphanede güncellenmiş. Projeniz eski (kaydedilmiş)
            bilgilerle çalışmaya devam ediyor — bozulmadı. İsterseniz güncel bilgileri alabilirsiniz.
          </span>
          <button className="yk-btn gh sm" onClick={refreshAll}>Tümünü tazele</button>
        </div>
      )}

      <div className="yk-grid yk-g4" style={{ marginBottom: 16 }}>
        <div className="yk-stat"><div className="k">Mahal</div><div className="v">{totals.rooms}</div>
          <div className="n">{totals.lines} satır</div></div>
        <div className="yk-stat"><div className="k">Toplam cihaz</div><div className="v">{totals.qty}</div>
          <div className="n">{totals.distinct} farklı model</div></div>
        <div className="yk-stat"><div className="k">Toplam güç</div>
          <div className="v">{totals.watt >= 1000 ? tr(totals.watt / 1000, 2) : tr(totals.watt, 0)}
            <span className="u">{totals.watt >= 1000 ? 'kW' : 'W'}</span></div>
          <div className="n">{totals.unknownQty ? `${totals.unknownQty} adette yük bilgisi yok` : 'tüm cihazlar hesaplandı'}</div></div>
        <div className="yk-stat"><div className="k">Toplam akım</div>
          <div className="v">{tr(totals.amp, 2)}<span className="u">A</span></div>
          <div className="n">{totals.passiveQty ? `${totals.passiveQty} pasif cihaz hariç` : '—'}</div></div>
      </div>

      <div className="yk-tabs">
        <button className={tab === 'mahal' ? 'on' : ''} onClick={() => setTab('mahal')}>Mahal bazlı</button>
        <button className={tab === 'cihaz' ? 'on' : ''} onClick={() => setTab('cihaz')}>Cihaz bazlı</button>
        <button className={tab === 'ozet' ? 'on' : ''} onClick={() => setTab('ozet')}>Özet</button>
        <button className={tab === 'teklif' ? 'on' : ''} onClick={() => setTab('teklif')}>Teklif</button>
        <button className={tab === 'excel' ? 'on' : ''} onClick={() => setTab('excel')}>Excel önizleme</button>
      </div>

      {/* ── MAHAL BAZLI ── */}
      {tab === 'mahal' && (
        <>
          <div className="yk-row" style={{ marginBottom: 14 }}>
            <button className="yk-btn gh" onClick={() => setRoomModal({ name: '' })}>+ Mahal ekle</button>
            {!!locations.length && (
              <button className="yk-btn gh" onClick={() => setRoomBulk(true)}>Mahal kütüphanesinden seç</button>
            )}
            <span style={{ flex: 1 }} />
            <button className="yk-btn" disabled={!rooms.length}
              onClick={() => setPicker({ roomId: rooms[0]?.id })}>+ Cihaz ekle</button>
          </div>

          {!rooms.length ? (
            <div className="yk-card">
              <Empty icon="🚪" title="Projede henüz mahal yok"
                action={<>
                  <button className="yk-btn" onClick={() => setRoomModal({ name: '' })}>+ Mahal ekle</button>{' '}
                  {!!locations.length && <button className="yk-btn gh" onClick={() => setRoomBulk(true)}>Kütüphaneden seç</button>}
                </>}>
                Önce mahalleri (MAIN SALOON, MASTER CABIN…) ekleyin; sonra her mahale cihaz atayın.
              </Empty>
            </div>
          ) : (
            byRoom.map((g) => (
              <div className="yk-card" key={g.room.id} style={{ marginBottom: 14 }}>
                <div className="yk-card-h">
                  <span>{g.room.name}</span>
                  <span className="yk-b mu">{g.qty} adet</span>
                  {g.watt > 0 && <span className="yk-b">{wattText(g.watt)}</span>}
                  {g.amp > 0 && <span className="yk-b">{tr(g.amp, 2)} A</span>}
                  <span className="grow" />
                  <button className="yk-btn gh sm" onClick={() => setPicker({ roomId: g.room.id })}>+ Cihaz</button>
                  <button className="yk-btn gh sm" onClick={() => setRoomModal({ ...g.room })}>Adı</button>
                  <button className="yk-btn dg sm" onClick={() => setDelRoom(g.room)}>Sil</button>
                </div>

                {!g.lines.length ? (
                  <div className="yk-hint" style={{ padding: '10px 2px' }}>
                    Bu mahalde henüz cihaz yok. <span className="yk-link" onClick={() => setPicker({ roomId: g.room.id })}>Cihaz ekleyin →</span>
                  </div>
                ) : (
                  <div className="yk-tw">
                    <table className="yk-t">
                      <thead>
                        <tr>
                          <th style={{ width: 58 }}>Foto</th>
                          <th>Marka / model</th><th>Cihaz</th><th>Tip</th>
                          <th className="ctr" style={{ width: 120 }}>Adet</th>
                          <th className="num">Birim</th><th className="num">Toplam</th>
                          <th style={{ width: 190 }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.lines.map((l) => {
                          const st = stale.get(l.id);
                          return (
                            <tr key={l.id}>
                              <td>{l.snap.photo_url
                                ? <img className="yk-thumb" src={l.snap.photo_url} alt="" loading="lazy" />
                                : <div className="yk-thumb ph">📷</div>}</td>
                              <td>
                                <div style={{ fontWeight: 700 }}>{l.snap.brand}</div>
                                <div style={{ color: 'var(--yk-muted)' }}>{l.snap.model}</div>
                                {st && <span className="yk-b wn" style={{ marginTop: 4 }}>kütüphanede değişti</span>}
                              </td>
                              <td style={{ maxWidth: 300, color: 'var(--yk-muted)' }}>{l.snap.name}</td>
                              <td>{l.snap.category && <span className="yk-b mu">{l.snap.category}</span>}</td>
                              <td className="ctr">
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <button className="yk-btn gh sm" onClick={() => setQty(l, l.qty - 1)}>−</button>
                                  <input className="yk-in" style={{ width: 54, padding: '4px 6px', textAlign: 'center' }}
                                    inputMode="numeric" value={l.qty}
                                    onChange={(e) => setQty(l, e.target.value.replace(/[^\d]/g, ''))} />
                                  <button className="yk-btn gh sm" onClick={() => setQty(l, l.qty + 1)}>+</button>
                                </div>
                              </td>
                              <td className="num">{isPassive(l.snap) ? '—' : wattText(l.unitW)}</td>
                              <td className="num" style={{ fontWeight: 700 }}>
                                {isPassive(l.snap) ? '—' : wattText(l.totalW)}
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <button className="yk-btn gh sm" onClick={() => setDetail(l)}>Detay</button>{' '}
                                {st && <><button className="yk-btn gh sm" onClick={() => refreshOne(l)} title="Kütüphaneden tazele">⟳</button>{' '}</>}
                                <button className="yk-btn dg sm" onClick={() => removeItem(l)}>×</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </>
      )}

      {/* ── CİHAZ BAZLI ── */}
      {tab === 'cihaz' && (
        !byDevice.length ? (
          <div className="yk-card"><Empty icon="📦" title="Projede cihaz yok" /></div>
        ) : (
          <div className="yk-tw">
            <table className="yk-t">
              <thead>
                <tr>
                  <th style={{ width: 58 }}>Foto</th><th>Marka</th><th>Model</th><th>Cihaz</th><th>Tip</th>
                  <th className="num">Toplam adet</th><th className="num">Birim güç</th>
                  <th className="num">Toplam güç</th><th>Mahaller</th>
                </tr>
              </thead>
              <tbody>
                {byDevice.map((d) => (
                  <tr key={d.key}>
                    <td>{d.snap.photo_url
                      ? <img className="yk-thumb" src={d.snap.photo_url} alt="" loading="lazy" />
                      : <div className="yk-thumb ph">📷</div>}</td>
                    <td style={{ fontWeight: 600 }}>{d.snap.brand}</td>
                    <td style={{ fontWeight: 600 }}>{d.snap.model}</td>
                    <td style={{ maxWidth: 280, color: 'var(--yk-muted)' }}>{d.snap.name}</td>
                    <td>{d.snap.category && <span className="yk-b mu">{d.snap.category}</span>}</td>
                    <td className="num" style={{ fontWeight: 800, fontSize: 15 }}>{d.qty}</td>
                    <td className="num">{isPassive(d.snap) ? '—' : wattText(devicePowerW(d.snap))}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{isPassive(d.snap) ? '—' : wattText(d.watt)}</td>
                    <td style={{ fontSize: 12, color: 'var(--yk-muted)', maxWidth: 320 }}>
                      {d.rooms.map((r) => `${r.name} (${r.qty})`).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'var(--yk-panel2)', fontWeight: 800 }}>
                  <td colSpan={5}>GENEL TOPLAM</td>
                  <td className="num">{totals.qty}</td>
                  <td className="num">—</td>
                  <td className="num">{wattText(totals.watt)}</td>
                  <td>{tr(totals.amp, 2)} A</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )
      )}

      {/* ── ÖZET ── */}
      {tab === 'ozet' && <Summary project={project} byRoom={byRoom} byDevice={byDevice} totals={totals} />}

      {/* ── TEKLİF ── */}
      {tab === 'teklif' && (
        <QuoteTab
          project={project} quote={quote} company={company} rooms={rooms} busy={quoting}
          onSettings={() => setQuoteSettings({
            customer_title: project.customer_title || project.client || '',
            project_address: project.project_address || project.boat || '',
            quote_no: project.quote_no || '',
            quote_date: project.quote_date || new Date().toISOString().slice(0, 10),
            currency: project.currency || 'EUR',
            vat_rate: Math.round((Number(project.vat_rate ?? 0.2)) * 1000) / 10,
            markup: Math.round((Number(project.markup ?? 0)) * 1000) / 10,
            fx_rate: project.fx_rate ?? '',
            payment_terms: project.payment_terms || '',
            quote_notes: project.quote_notes || '',
          })}
          onService={() => setServiceModal({ roomId: rooms[0]?.id, qty: 1, category: 'Hizmet' })}
          onPrice={setPrice}
          onRemove={removeItem}
          onExport={exportQuote}
        />
      )}

      {/* ── EXCEL ÖNİZLEME ── */}
      {tab === 'excel' && (
        <>
          <div className="yk-alert">
            Aşağıdaki tablo, <b>Excel’e aktar</b> dediğinizde üretilecek dosyanın birebir taslağıdır.
            Fotoğraflar dosyada ilgili hücreye gömülür. Kullanılan şablon:{' '}
            <b>{templates.find((t) => t.id === project.template_id)?.name
              || templates.find((t) => t.is_default)?.name
              || 'TMS Standart Yük Listesi'}</b>
          </div>
          {previewRows.length
            ? <TemplatePreview spec={spec} rows={previewRows} title={project.name} />
            : <div className="yk-card"><Empty icon="📄" title="Önizlenecek satır yok" /></div>}
        </>
      )}

      {/* ── Pencereler ── */}
      <DevicePicker
        open={!!picker} devices={devices.filter((d) => !d.archived)} rooms={rooms}
        defaultRoomId={picker?.roomId} busy={pickBusy}
        onClose={() => setPicker(null)} onAdd={onAddDevices}
      />

      <Modal open={!!roomModal} title={roomModal?.id ? 'Mahal adını değiştir' : 'Mahal ekle'}
        onClose={() => setRoomModal(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setRoomModal(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!roomModal?.name?.trim()} onClick={async () => {
            if (roomModal.id) {
              try {
                await updateRoom(roomModal.id, { name: roomModal.name.trim() });
                setRoomModal(null); await load(); toast.show('Mahal adı güncellendi.');
              } catch (e) { toast.show(friendlyError(e), 'er'); }
            } else {
              addRooms(roomModal.name.split('\n'));
            }
          }}>Kaydet</button>
        </>}>
        <Field label="Mahal adı" hint={roomModal?.id ? '' : 'Her satıra bir mahal yazarak birden çok mahal ekleyebilirsiniz.'}>
          {roomModal?.id
            ? <input className="yk-in" autoFocus value={roomModal.name}
                onChange={(e) => setRoomModal((s) => ({ ...s, name: e.target.value }))} />
            : <textarea className="yk-ta" autoFocus value={roomModal?.name || ''}
                onChange={(e) => setRoomModal((s) => ({ ...s, name: e.target.value }))}
                placeholder={'MAIN SALOON\nMASTER CABIN\nFLY BRIDGE'} />}
        </Field>
      </Modal>

      <Modal open={roomBulk} wide title="Mahal kütüphanesinden seç" onClose={() => { setRoomBulk(false); setPickedLocs([]); }}
        footer={<>
          <button className="yk-btn gh" onClick={() => { setRoomBulk(false); setPickedLocs([]); }}>Vazgeç</button>
          <button className="yk-btn" disabled={!pickedLocs.length} onClick={() => addRooms(pickedLocs)}>
            {pickedLocs.length ? `${pickedLocs.length} mahali ekle` : 'Mahal seçin'}
          </button>
        </>}>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {locations.map((l) => {
            const exists = rooms.some((r) => r.name.toLocaleUpperCase('tr') === l.name.toLocaleUpperCase('tr'));
            const on = pickedLocs.includes(l.name);
            return (
              <button key={l.id} disabled={exists} className={'yk-btn sm ' + (on ? '' : 'gh')}
                style={exists ? { opacity: .4 } : undefined}
                onClick={() => setPickedLocs((s) => s.includes(l.name) ? s.filter((x) => x !== l.name) : [...s, l.name])}>
                {exists ? '✓ ' : on ? '● ' : ''}{l.name}
              </button>
            );
          })}
        </div>
        {!locations.length && <Empty icon="🚪" title="Mahal kütüphanesi boş"
          action={<a className="yk-btn" href="/yuk/mahaller">Mahaller sayfasına git</a>} />}
      </Modal>

      <Modal open={!!editProject} title="Proje bilgileri" onClose={() => setEditProject(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setEditProject(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!editProject?.name?.trim()} onClick={saveProject}>Kaydet</button>
        </>}>
        {editProject && (
          <>
            <Field label="Proje adı *">
              <input className="yk-in" value={editProject.name}
                onChange={(e) => setEditProject((s) => ({ ...s, name: e.target.value }))} />
            </Field>
            <div className="yk-row">
              <Field label="Müşteri" style={{ flex: 1 }}>
                <input className="yk-in" value={editProject.client || ''}
                  onChange={(e) => setEditProject((s) => ({ ...s, client: e.target.value }))} />
              </Field>
              <Field label="Tekne / yapı" style={{ flex: 1 }}>
                <input className="yk-in" value={editProject.boat || ''}
                  onChange={(e) => setEditProject((s) => ({ ...s, boat: e.target.value }))} />
              </Field>
              <Field label="Kod" style={{ flex: 1 }}>
                <input className="yk-in" value={editProject.project_code || ''}
                  onChange={(e) => setEditProject((s) => ({ ...s, project_code: e.target.value }))} />
              </Field>
            </div>
            <div className="yk-row">
              <Field label="Durum" style={{ flex: 1 }}>
                <select className="yk-sel" value={editProject.status || 'devam'}
                  onChange={(e) => setEditProject((s) => ({ ...s, status: e.target.value }))}>
                  <option value="devam">Devam ediyor</option>
                  <option value="tamamlandı">Tamamlandı</option>
                  <option value="arşiv">Arşiv</option>
                </select>
              </Field>
              <Field label="Excel şablonu" style={{ flex: 2 }}>
                <select className="yk-sel" value={editProject.template_id || ''}
                  onChange={(e) => setEditProject((s) => ({ ...s, template_id: e.target.value }))}>
                  <option value="">Varsayılan şablon</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Excel sayfa adı" hint="Boş bırakılırsa şablondaki sayfa adı kullanılır.">
              <input className="yk-in" value={editProject.sheet_title || ''}
                onChange={(e) => setEditProject((s) => ({ ...s, sheet_title: e.target.value }))}
                placeholder={spec.sheetName} />
            </Field>
            <Field label="Açıklama">
              <textarea className="yk-ta" style={{ minHeight: 60 }} value={editProject.description || ''}
                onChange={(e) => setEditProject((s) => ({ ...s, description: e.target.value }))} />
            </Field>
          </>
        )}
      </Modal>

      <ItemDetail item={detail} stale={detail ? stale.get(detail.id) : null} rooms={rooms}
        onClose={() => setDetail(null)}
        onMove={async (roomId) => { await moveItem(detail, roomId); setDetail(null); }}
        onRefresh={async () => { await refreshOne(detail); setDetail(null); }}
        onNote={async (note) => { await updateItem(detail.id, { note }); await load(); }} />

      <Modal open={!!quoteSettings} wide title="Teklif ayarları" onClose={() => setQuoteSettings(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setQuoteSettings(null)}>Vazgeç</button>
          <button className="yk-btn" onClick={saveQuoteSettings}>Kaydet</button>
        </>}>
        {quoteSettings && (() => {
          const set = (k) => (e) => setQuoteSettings((s) => ({ ...s, [k]: e.target.value }));
          return (
            <>
              <div className="yk-row">
                <Field label="Teklif başlığındaki müşteri adı" style={{ flex: 2 }}
                  hint="Teklifin sol üstünde büyük punto ile görünür.">
                  <input className="yk-in" value={quoteSettings.customer_title} onChange={set('customer_title')}
                    placeholder="ARES YATÇILIK" />
                </Field>
                <Field label="Teklif no" style={{ flex: 1 }}>
                  <input className="yk-in" value={quoteSettings.quote_no} onChange={set('quote_no')} placeholder="TKF-2026-014" />
                </Field>
                <Field label="Teklif tarihi" style={{ flex: 1 }}>
                  <input className="yk-in" type="date" value={quoteSettings.quote_date || ''} onChange={set('quote_date')} />
                </Field>
              </div>
              <Field label="Proje adresi">
                <input className="yk-in" value={quoteSettings.project_address} onChange={set('project_address')} />
              </Field>
              <div className="yk-row">
                <Field label="Para birimi" style={{ flex: 1 }}>
                  <select className="yk-sel" value={quoteSettings.currency} onChange={set('currency')}>
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.label}</option>)}
                  </select>
                </Field>
                <Field label="KDV (%)" style={{ flex: 1 }}>
                  <input className="yk-in" inputMode="decimal" value={quoteSettings.vat_rate} onChange={set('vat_rate')} />
                </Field>
                <Field label="Genel fiyat farkı (%)" style={{ flex: 1 }}
                  hint="Tüm birim fiyatlara uygulanır.">
                  <input className="yk-in" inputMode="decimal" value={quoteSettings.markup} onChange={set('markup')} placeholder="0" />
                </Field>
                <Field label="Kur (1 birim = ? ₺)" style={{ flex: 1 }}
                  hint="Sadece iç maliyet dökümünde kullanılır.">
                  <input className="yk-in" inputMode="decimal" value={quoteSettings.fx_rate} onChange={set('fx_rate')} placeholder="47,50" />
                </Field>
              </div>
              <Field label="Ödeme koşulları" hint="Teklifin altına olduğu gibi yazılır.">
                <textarea className="yk-ta" value={quoteSettings.payment_terms} onChange={set('payment_terms')}
                  placeholder={'ÖDEME:\n  - %80 SÖZLEŞME İMZASINDA PEŞİN\n  - %20 ÜRÜN TESLİMİNDE'} />
              </Field>
              <Field label="Notlar">
                <textarea className="yk-ta" style={{ minHeight: 60 }} value={quoteSettings.quote_notes} onChange={set('quote_notes')} />
              </Field>
            </>
          );
        })()}
      </Modal>

      <Modal open={!!serviceModal} title="Hizmet / manuel kalem ekle" onClose={() => setServiceModal(null)}
        footer={<>
          <button className="yk-btn gh" onClick={() => setServiceModal(null)}>Vazgeç</button>
          <button className="yk-btn" disabled={!serviceModal?.title?.trim() || !serviceModal?.roomId} onClick={addService}>Ekle</button>
        </>}>
        {serviceModal && (() => {
          const set = (k) => (e) => setServiceModal((s) => ({ ...s, [k]: e.target.value }));
          return (
            <>
              <div className="yk-alert">
                Mühendislik, montaj, programlama gibi cihaz olmayan kalemler için. Kütüphaneye eklenmez,
                yalnızca bu projede kalır.
              </div>
              <div className="yk-row">
                <Field label="Grup / mahal" style={{ flex: 1 }}>
                  <select className="yk-sel" value={serviceModal.roomId || ''} onChange={set('roomId')}>
                    {rooms.map((r2) => <option key={r2.id} value={r2.id}>{r2.name}</option>)}
                  </select>
                </Field>
                <Field label="Kod / başlık *" style={{ flex: 1 }}>
                  <input className="yk-in" autoFocus value={serviceModal.title || ''} onChange={set('title')} placeholder="TMS_01" />
                </Field>
              </div>
              <Field label="Açıklama">
                <textarea className="yk-ta" style={{ minHeight: 60 }} value={serviceModal.description || ''}
                  onChange={set('description')}
                  placeholder="Saha süpervizyonu, dokümantasyon, devreye alma ve programlama" />
              </Field>
              <div className="yk-row">
                <Field label="Tip" style={{ flex: 2 }}>
                  <input className="yk-in" value={serviceModal.category || ''} onChange={set('category')}
                    placeholder="SOFTWARE DESIGN & PROGRAMMING" />
                </Field>
                <Field label="Adet" style={{ flex: '0 0 90px' }}>
                  <input className="yk-in" inputMode="numeric" value={serviceModal.qty ?? 1} onChange={set('qty')} />
                </Field>
                <Field label="Birim fiyat" style={{ flex: 1 }}>
                  <input className="yk-in" inputMode="decimal" value={serviceModal.price ?? ''} onChange={set('price')} placeholder="30000" />
                </Field>
                <Field label="Maliyet" style={{ flex: 1 }}>
                  <input className="yk-in" inputMode="decimal" value={serviceModal.cost ?? ''} onChange={set('cost')} />
                </Field>
              </div>
            </>
          );
        })()}
      </Modal>

      <Confirm open={!!delRoom} danger title="Mahal silinsin mi?"
        body={<><b>{delRoom?.name}</b> mahali ve içindeki tüm cihaz satırları silinecek.</>}
        onCancel={() => setDelRoom(null)}
        onConfirm={async () => {
          try { await deleteRoom(delRoom.id); setDelRoom(null); await load(); toast.show('Mahal silindi.'); }
          catch (e) { toast.show(friendlyError(e), 'er'); }
        }} />
      {toast.node}
    </YukShell>
  );
}

/* ───────────────── Özet sekmesi ───────────────── */

function Summary({ project, byRoom, byDevice, totals }) {
  const byBrand = useMemo(() => {
    const m = new Map();
    for (const d of byDevice) {
      const k = d.snap.brand || 'Belirtilmemiş';
      const cur = m.get(k) || { brand: k, qty: 0, watt: 0, models: 0 };
      cur.qty += d.qty; cur.watt += d.watt; cur.models += 1;
      m.set(k, cur);
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [byDevice]);

  const byCat = useMemo(() => {
    const m = new Map();
    for (const d of byDevice) {
      const k = d.snap.category || 'Sınıflandırılmamış';
      const cur = m.get(k) || { cat: k, qty: 0, watt: 0 };
      cur.qty += d.qty; cur.watt += d.watt;
      m.set(k, cur);
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [byDevice]);

  const missing = byDevice.filter((d) => d.hasUnknown);

  return (
    <>
      {!!missing.length && (
        <div className="yk-alert wn">
          <b>{missing.length} cihazın</b> elektriksel yük bilgisi eksik; toplam güce dâhil edilemedi:{' '}
          {missing.slice(0, 6).map((d) => deviceTitle(d.snap)).join(', ')}
          {missing.length > 6 ? ` ve ${missing.length - 6} tane daha` : ''}.
          Cihaz kütüphanesinden gerilim/akım veya güç değerlerini girerek tamamlayabilirsiniz.
        </div>
      )}

      <div className="yk-grid yk-g2">
        <div className="yk-card">
          <div className="yk-card-h">Mahal bazlı yük dağılımı</div>
          <div className="yk-tw" style={{ border: 'none' }}>
            <table className="yk-t">
              <thead><tr><th>Mahal</th><th className="num">Adet</th><th className="num">Güç</th><th className="num">Akım</th></tr></thead>
              <tbody>
                {byRoom.filter((g) => g.lines.length).map((g) => (
                  <tr key={g.room.id}>
                    <td style={{ fontWeight: 600 }}>{g.room.name}</td>
                    <td className="num">{g.qty}</td>
                    <td className="num">{wattText(g.watt)}</td>
                    <td className="num">{tr(g.amp, 2)} A</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr style={{ background: 'var(--yk-panel2)', fontWeight: 800 }}>
                <td>TOPLAM</td><td className="num">{totals.qty}</td>
                <td className="num">{wattText(totals.watt)}</td><td className="num">{tr(totals.amp, 2)} A</td>
              </tr></tfoot>
            </table>
          </div>
        </div>

        <div className="yk-card">
          <div className="yk-card-h">Marka dağılımı</div>
          <div className="yk-tw" style={{ border: 'none' }}>
            <table className="yk-t">
              <thead><tr><th>Marka</th><th className="num">Model</th><th className="num">Adet</th><th className="num">Güç</th></tr></thead>
              <tbody>
                {byBrand.map((b) => (
                  <tr key={b.brand}>
                    <td style={{ fontWeight: 600 }}>{b.brand}</td>
                    <td className="num">{b.models}</td>
                    <td className="num">{b.qty}</td>
                    <td className="num">{wattText(b.watt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="yk-card">
          <div className="yk-card-h">Cihaz tipine göre</div>
          <div className="yk-tw" style={{ border: 'none' }}>
            <table className="yk-t">
              <thead><tr><th>Tip</th><th className="num">Adet</th><th className="num">Güç</th></tr></thead>
              <tbody>
                {byCat.map((c) => (
                  <tr key={c.cat}>
                    <td style={{ fontWeight: 600 }}>{c.cat}</td>
                    <td className="num">{c.qty}</td>
                    <td className="num">{wattText(c.watt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="yk-card">
          <div className="yk-card-h">Proje künyesi</div>
          <table className="yk-t">
            <tbody>
              {[
                ['Proje', project.name], ['Müşteri', project.client || '—'],
                ['Tekne / yapı', project.boat || '—'], ['Proje kodu', project.project_code || '—'],
                ['Mahal sayısı', totals.rooms], ['Satır sayısı', totals.lines],
                ['Toplam cihaz', totals.qty], ['Farklı model', totals.distinct],
                ['Toplam güç', wattText(totals.watt)], ['Toplam akım', tr(totals.amp, 2) + ' A'],
                ['Pasif cihaz', totals.passiveQty], ['Yük bilgisi eksik', totals.unknownQty],
              ].map(([k, v]) => (
                <tr key={k}><td style={{ color: 'var(--yk-muted)', width: '48%' }}>{k}</td>
                  <td style={{ fontWeight: 600 }}>{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ───────────────── Satır detayı ───────────────── */

function ItemDetail({ item, stale, rooms, onClose, onMove, onRefresh, onNote }) {
  const [note, setNote] = useState('');
  useEffect(() => { setNote(item?.note || ''); }, [item]);
  if (!item) return null;
  const s = item.snap;

  return (
    <Modal open={!!item} wide title={`${s.brand || ''} ${s.model || ''}`.trim() || 'Cihaz'} onClose={onClose}
      footer={<>
        <button className="yk-btn gh" onClick={onClose}>Kapat</button>
        {stale && <button className="yk-btn" onClick={onRefresh}>⟳ Kütüphaneden tazele</button>}
      </>}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        {s.photo_url
          ? <img src={s.photo_url} alt="" style={{ width: 190, borderRadius: 10, background: '#fff', padding: 6, border: '1px solid var(--yk-line)' }} />
          : <div className="yk-dev-img ph" style={{ width: 190, height: 190, flex: '0 0 190px' }}>📷</div>}
        <div style={{ flex: 1, minWidth: 260 }}>
          <table className="yk-t">
            <tbody>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Cihaz</td><td>{s.name || '—'}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Tip</td><td>{s.category || '—'}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Adet</td><td style={{ fontWeight: 700 }}>{item.qty}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Ölçüler</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{dimensionsText(s) || '—'}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Besleme</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{supplyText(s) || '—'}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Yük</td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{loadText(s) || '—'}</td></tr>
              <tr><td style={{ color: 'var(--yk-muted)' }}>Toplam güç</td>
                <td style={{ fontWeight: 700 }}>{isPassive(s) ? 'Pasif' : wattText(item.totalW)}</td></tr>
              {(s.specs || []).filter((x) => x.k || x.v).map((x, i) => (
                <tr key={i}><td style={{ color: 'var(--yk-muted)' }}>{x.k}</td><td>{x.v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {stale && (
        <div className="yk-alert wn" style={{ marginTop: 14 }}>
          <b>Kütüphanede değişmiş alanlar</b> — proje bu satırda hâlâ eski değerleri kullanıyor:
          <table className="yk-t" style={{ marginTop: 8 }}>
            <thead><tr><th>Alan</th><th>Projedeki (kayıtlı)</th><th>Kütüphanedeki (güncel)</th></tr></thead>
            <tbody>
              {stale.diff.map((d) => (
                <tr key={d.field}>
                  <td style={{ fontWeight: 600 }}>{FIELD_LABELS[d.field] || d.field}</td>
                  <td style={{ color: 'var(--yk-muted)' }}>{String(d.old ?? '—').slice(0, 90) || '—'}</td>
                  <td>{String(d.now ?? '—').slice(0, 90) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="yk-row" style={{ marginTop: 14 }}>
        <Field label="Mahali değiştir" style={{ flex: 1, marginBottom: 0 }}>
          <select className="yk-sel" value={item.room_id} onChange={(e) => onMove(e.target.value)}>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="Satır notu" style={{ flex: 2, marginBottom: 0 }}>
          <input className="yk-in" value={note} onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (item.note || '') && onNote(note)} placeholder="Montaj notu, kablo tipi…" />
        </Field>
      </div>
    </Modal>
  );
}

/* ───────────────── Teklif sekmesi ───────────────── */

function QuoteTab({ project, quote, company, rooms, busy, onSettings, onService, onPrice, onRemove, onExport }) {
  const cur = project?.currency || 'EUR';
  const t = quote.totals;
  const hasRooms = rooms.length > 0;

  return (
    <>
      <div className="yk-row" style={{ marginBottom: 14 }}>
        <button className="yk-btn gh" onClick={onSettings}>⚙ Teklif ayarları</button>
        <button className="yk-btn gh" disabled={!hasRooms} onClick={onService}>+ Hizmet kalemi</button>
        <span style={{ flex: 1 }} />
        <button className="yk-btn gh" disabled={busy} onClick={() => onExport(true)}
          title="Teklife maliyet ve kârlılık sayfası da eklenir">
          ⬇ Teklif + maliyet dökümü
        </button>
        <button className="yk-btn" disabled={busy} onClick={() => onExport(false)}>
          {busy ? <><Spinner /> Hazırlanıyor…</> : '⬇ Teklif formu'}
        </button>
      </div>

      {!!t.missingPrice && (
        <div className="yk-alert wn">
          <b>{t.missingPrice} kalemin</b> fiyatı girilmemiş; genel toplama dâhil edilmedi.
          Aşağıdaki tablodan satır fiyatını yazabilir ya da cihaz kütüphanesinden liste fiyatını
          tanımlayabilirsiniz.
        </div>
      )}

      <div className="yk-grid yk-g4" style={{ marginBottom: 16 }}>
        <div className="yk-stat">
          <div className="k">Ara toplam (KDV hariç)</div>
          <div className="v" style={{ fontSize: 22 }}>{money(t.subtotal, cur)}</div>
          <div className="n">{t.lines} kalem · {t.qty} adet</div>
        </div>
        <div className="yk-stat">
          <div className="k">KDV (%{Math.round((t.vatRate || 0) * 100)})</div>
          <div className="v" style={{ fontSize: 22 }}>{money(t.vat, cur)}</div>
          <div className="n">{t.markup ? `fiyat farkı %${(t.markup * 100).toFixed(1)}` : 'fiyat farkı yok'}</div>
        </div>
        <div className="yk-stat">
          <div className="k">Genel toplam</div>
          <div className="v" style={{ fontSize: 22 }}>{money(t.grand, cur)}</div>
          <div className="n">{t.subtotalLocal ? `≈ ${money(t.subtotalLocal, 'TRY', 0)} (KDV hariç)` : 'kur girilmedi'}</div>
        </div>
        <div className="yk-stat">
          <div className="k">Kârlılık</div>
          <div className="v" style={{ fontSize: 22 }}>
            {t.cost > 0 ? `%${(t.margin * 100).toFixed(1)}` : '—'}
          </div>
          <div className="n">{t.cost > 0 ? `kâr ${money(t.profit, cur)}` : 'maliyet girilmemiş'}</div>
        </div>
      </div>

      {!quote.groups.length ? (
        <div className="yk-card">
          <Empty icon="🧾" title="Teklifte kalem yok">
            Mahal ekleyip cihaz atadığınızda teklif otomatik oluşur.
          </Empty>
        </div>
      ) : (
        <>
          {quote.groups.map((g) => (
            <div className="yk-card" key={g.room.id} style={{ marginBottom: 14 }}>
              <div className="yk-card-h">
                <span>{g.room.name}</span>
                <span className="grow" />
                <span className="yk-b">{money(g.total, cur)}</span>
              </div>
              <div className="yk-tw">
                <table className="yk-t">
                  <thead>
                    <tr>
                      <th>Model</th><th>Marka</th><th>Açıklama</th><th>Tip</th>
                      <th className="ctr" style={{ width: 60 }}>Adet</th>
                      <th className="num" style={{ width: 140 }}>Birim fiyat</th>
                      <th className="num" style={{ width: 130 }}>Tutar</th>
                      <th style={{ width: 50 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.lines.map((l) => (
                      <tr key={l.id}>
                        <td style={{ fontWeight: 700 }}>
                          {l.snap.model || '—'}
                          {l.is_service && <span className="yk-b mu" style={{ marginLeft: 6 }}>hizmet</span>}
                        </td>
                        <td>{l.snap.brand || '—'}</td>
                        <td style={{ maxWidth: 320, color: 'var(--yk-muted)' }}>{l.snap.name}</td>
                        <td>{l.snap.category && <span className="yk-b mu">{l.snap.category}</span>}</td>
                        <td className="ctr">{l.qty}</td>
                        <td className="num">
                          <input className="yk-in" style={{ padding: '4px 8px', textAlign: 'right' }}
                            inputMode="decimal"
                            defaultValue={l.basePrice ?? ''}
                            placeholder={l.basePrice === null ? 'fiyat yok' : ''}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              const curVal = l.basePrice === null ? '' : String(l.basePrice);
                              if (v !== curVal) onPrice(l, v);
                            }} />
                        </td>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {l.lineTotal === null ? '—' : money(l.lineTotal, cur)}
                        </td>
                        <td><button className="yk-btn dg sm" onClick={() => onRemove(l)}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <div className="yk-card">
            <div className="yk-card-h">Mahal bazlı özet</div>
            <div className="yk-tw" style={{ border: 'none' }}>
              <table className="yk-t">
                <tbody>
                  {quote.groups.map((g) => (
                    <tr key={g.room.id}>
                      <td style={{ fontWeight: 600 }}>{g.room.name}</td>
                      <td className="num">{money(g.total, cur)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--yk-panel2)', fontWeight: 800 }}>
                    <td>PROJE GENEL TOPLAMI KDV HARİÇ</td>
                    <td className="num">{money(t.subtotal, cur)}</td>
                  </tr>
                  {!!t.vatRate && (
                    <>
                      <tr><td style={{ color: 'var(--yk-muted)' }}>KDV (%{Math.round(t.vatRate * 100)})</td>
                        <td className="num">{money(t.vat, cur)}</td></tr>
                      <tr style={{ background: 'var(--yk-panel2)', fontWeight: 800 }}>
                        <td>GENEL TOPLAM (KDV DAHİL)</td>
                        <td className="num">{money(t.grand, cur)}</td></tr>
                    </>
                  )}
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}

      {(project?.payment_terms || project?.quote_notes) && (
        <div className="yk-card">
          <div className="yk-card-h">Ödeme koşulları ve notlar</div>
          <div className="yk-hint" style={{ whiteSpace: 'pre-wrap' }}>
            {[project.payment_terms, project.quote_notes].filter(Boolean).join('\n\n')}
          </div>
        </div>
      )}
    </>
  );
}
