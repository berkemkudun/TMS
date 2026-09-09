'use client';
// Yük listesi modülünün veri erişim katmanı (Supabase).

import { supabase, BUCKET } from '../supabase';
import { makeSnapshot } from './model';

/** Tablo eksikse anlaşılır Türkçe hata verir. */
export function friendlyError(e, hint = '') {
  if (!e) return '';
  const m = String(e.message || e);
  if (/does not exist|schema cache|relation .* does not exist/i.test(m)) {
    return 'Veritabanı tabloları bulunamadı. Supabase → SQL Editor’de "update-v7.sql" dosyasını çalıştırın.';
  }
  if (/row-level security|violates row-level/i.test(m)) {
    return 'Yazma izni yok. Supabase → SQL Editor’de "fix-rls.sql" ve "update-v7.sql" dosyalarını çalıştırın.';
  }
  if (/Failed to fetch|NetworkError/i.test(m)) {
    return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  }
  return (hint ? hint + ': ' : '') + m;
}

const ok = ({ data, error }) => { if (error) throw error; return data; };

/* ───────────────── Cihaz kütüphanesi ───────────────── */

export const listDevices = (includeArchived = false) => {
  let q = supabase.from('devices').select('*');
  if (!includeArchived) q = q.eq('archived', false);
  return q.order('brand').order('model').then(ok);
};

export const getDevice = (id) =>
  supabase.from('devices').select('*').eq('id', id).single().then(ok);

export const createDevice = (d) =>
  supabase.from('devices').insert(cleanDevice(d)).select().single().then(ok);

export const updateDevice = (id, d) =>
  supabase.from('devices')
    .update({ ...cleanDevice(d), updated_at: new Date().toISOString() })
    .eq('id', id).select().single().then(ok);

export const deleteDevice = (id) =>
  supabase.from('devices').delete().eq('id', id).then(ok);

export const archiveDevice = (id, archived = true) =>
  supabase.from('devices').update({ archived }).eq('id', id).then(ok);

const NUMERIC = ['width_mm', 'depth_mm', 'height_mm', 'weight_kg', 'power_w', 'voltage_v',
  'current_a', 'power_factor', 'list_price', 'cost_price', 'supplier_discount'];
function cleanDevice(d) {
  const out = { ...d };
  delete out.id; delete out.created_at;
  for (const k of NUMERIC) {
    const v = out[k];
    out[k] = v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.'));
    if (Number.isNaN(out[k])) out[k] = null;
  }
  if (!Array.isArray(out.specs)) out.specs = [];
  return out;
}

/** Excel'e gömülecek fotoğrafın en uzun kenarı (px). */
const PHOTO_MAX_EDGE = 1000;
/** Bu boyutun altındaki görseller olduğu gibi yüklenir. */
const PHOTO_PASSTHROUGH_BYTES = 250 * 1024;

/**
 * Görseli tarayıcıda küçültür. Excel'e gömülen fotoğraflar dosyayı hızla
 * büyüttüğü için kaynakta küçültmek hem çıktıyı hem yüklemeyi hafifletir.
 * Saydamlığı korumak adına PNG'ler PNG olarak yeniden kodlanır.
 */
async function shrinkImage(file) {
  if (file.size <= PHOTO_PASSTHROUGH_BYTES) return file;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;

  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= PHOTO_PASSTHROUGH_BYTES * 4) { bmp.close?.(); return file; }

    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();

    const png = /png/i.test(file.type);
    const blob = await new Promise((res) =>
      canvas.toBlob(res, png ? 'image/png' : 'image/jpeg', png ? undefined : 0.86));
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + (png ? '.png' : '.jpg');
    return new File([blob], name, { type: blob.type });
  } catch {
    return file;   // küçültülemezse özgün dosya yüklenir
  }
}

/**
 * Cihaz fotoğrafı yükler. Eski fotoğraf SİLİNMEZ — projelerdeki
 * anlık görüntüler (snapshot) eski görsele işaret ediyor olabilir.
 */
export async function uploadDevicePhoto(file) {
  const small = await shrinkImage(file);
  const ext = (small.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `devices/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, small, {
    cacheControl: '31536000', upsert: false, contentType: small.type || undefined,
  });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/* ───────────────── Mahal kütüphanesi ───────────────── */

export const listLocations = () =>
  supabase.from('load_locations').select('*').order('sort_order').order('name').then(ok);

export const createLocation = (l) =>
  supabase.from('load_locations').insert(l).select().single().then(ok);

export const updateLocation = (id, l) =>
  supabase.from('load_locations').update(l).eq('id', id).then(ok);

export const deleteLocation = (id) =>
  supabase.from('load_locations').delete().eq('id', id).then(ok);

/* ───────────────── Excel şablonları ───────────────── */

export const listTemplates = () =>
  supabase.from('excel_templates').select('*').order('created_at', { ascending: false }).then(ok);

export const createTemplate = (t) =>
  supabase.from('excel_templates').insert(t).select().single().then(ok);

export const updateTemplate = (id, t) =>
  supabase.from('excel_templates').update(t).eq('id', id).select().single().then(ok);

export const deleteTemplate = (id) =>
  supabase.from('excel_templates').delete().eq('id', id).then(ok);

/** Varsayılan yalnızca aynı tür (yuk / teklif) içinde değişir. */
export async function setDefaultTemplate(id, kind = 'yuk') {
  await supabase.from('excel_templates')
    .update({ is_default: false }).eq('kind', kind).neq('id', id);
  return supabase.from('excel_templates').update({ is_default: true }).eq('id', id).then(ok);
}

/* ───────────────── Projeler ───────────────── */

export const listProjects = () =>
  supabase.from('load_projects').select('*').order('created_at', { ascending: false }).then(ok);

export const getProject = (id) =>
  supabase.from('load_projects').select('*').eq('id', id).single().then(ok);

export const createProject = (p) =>
  supabase.from('load_projects').insert(p).select().single().then(ok);

export const updateProject = (id, p) =>
  supabase.from('load_projects')
    .update({ ...p, updated_at: new Date().toISOString() })
    .eq('id', id).select().single().then(ok);

export const deleteProject = (id) =>
  supabase.from('load_projects').delete().eq('id', id).then(ok);

/* ───────────────── Proje mahalleri ───────────────── */

export const listRooms = (projectId) =>
  supabase.from('load_project_rooms').select('*')
    .eq('project_id', projectId).order('sort_order').then(ok);

export const createRoom = (r) =>
  supabase.from('load_project_rooms').insert(r).select().single().then(ok);

export const updateRoom = (id, r) =>
  supabase.from('load_project_rooms').update(r).eq('id', id).then(ok);

export const deleteRoom = (id) =>
  supabase.from('load_project_rooms').delete().eq('id', id).then(ok);

/* ───────────────── Proje satırları ───────────────── */

export const listItems = (projectId) =>
  supabase.from('load_project_items').select('*')
    .eq('project_id', projectId).order('sort_order').then(ok);

/**
 * Cihazı mahale ekler. Cihazın O ANDAKİ bilgileri satıra kopyalanır;
 * kütüphanedeki kayıt sonradan değişse bile proje bozulmaz.
 */
export const addItem = ({ projectId, roomId, device, qty = 1, note = '', sortOrder = 0 }) =>
  supabase.from('load_project_items').insert({
    project_id: projectId,
    room_id: roomId,
    device_id: device?.id || null,
    qty,
    note,
    sort_order: sortOrder,
    snapshot: makeSnapshot(device),
    snapshot_at: new Date().toISOString(),
  }).select().single().then(ok);

export const updateItem = (id, patch) =>
  supabase.from('load_project_items').update(patch).eq('id', id).then(ok);

export const deleteItem = (id) =>
  supabase.from('load_project_items').delete().eq('id', id).then(ok);

/** Satırın anlık görüntüsünü kütüphanedeki güncel cihazla tazeler. */
export const refreshItemSnapshot = (id, device) =>
  supabase.from('load_project_items').update({
    snapshot: makeSnapshot(device),
    snapshot_at: new Date().toISOString(),
  }).eq('id', id).then(ok);

/** Projeyi tüm mahalleri ve satırlarıyla kopyalar. */
export async function duplicateProject(projectId, newName) {
  const [project, rooms, items] = await Promise.all([
    getProject(projectId), listRooms(projectId), listItems(projectId),
  ]);
  const copy = await createProject({
    name: newName || `${project.name} (kopya)`,
    client: project.client, boat: project.boat,
    project_code: project.project_code, description: project.description,
    template_id: project.template_id, sheet_title: project.sheet_title,
    owner: project.owner, status: 'devam',
  });
  const idMap = {};
  for (const r of rooms) {
    const nr = await createRoom({
      project_id: copy.id, name: r.name, note: r.note, sort_order: r.sort_order,
    });
    idMap[r.id] = nr.id;
  }
  if (items.length) {
    const rows = items.map((it) => ({
      project_id: copy.id,
      room_id: idMap[it.room_id],
      device_id: it.device_id,
      qty: it.qty,
      note: it.note,
      sort_order: it.sort_order,
      snapshot: it.snapshot,
      snapshot_at: it.snapshot_at,
    }));
    await supabase.from('load_project_items').insert(rows).then(ok);
  }
  return copy;
}

/* ───────────────── Firma künyesi (teklif başlığı) ───────────────── */

export async function getCompany() {
  const { data, error } = await supabase
    .from('company_profile').select('*').eq('id', 'default').maybeSingle();
  if (error) throw error;
  return data || {
    id: 'default', title: 'TMS Teknoloji Yönetim Sistemleri', branches: [], footer_note: '',
  };
}

export const saveCompany = (c) =>
  supabase.from('company_profile')
    .upsert({ ...c, id: 'default', updated_at: new Date().toISOString() })
    .select().single().then(ok);

/* ───────────────── Hizmet kalemleri ───────────────── */

/**
 * Cihaza bağlı olmayan kalem ekler (mühendislik, montaj, programlama…).
 * Snapshot elle doldurulur; kütüphaneye dokunmaz.
 */
export const addServiceItem = ({ projectId, roomId, title, description, category, qty = 1, price = null, cost = null, currency = 'EUR', sortOrder = 0 }) =>
  supabase.from('load_project_items').insert({
    project_id: projectId,
    room_id: roomId,
    device_id: null,
    qty,
    unit_price: price,
    is_service: true,
    sort_order: sortOrder,
    snapshot: {
      brand: '', model: title || '', name: description || '', category: category || 'Hizmet',
      photo_url: null, specs: [], phase: 'PASIF',
      list_price: price, cost_price: cost, currency,
      _device_id: null, _taken_at: new Date().toISOString(),
    },
  }).select().single().then(ok);

/** Teklif şablonlarını türe göre listeler. */
export const listTemplatesByKind = (kind) =>
  supabase.from('excel_templates').select('*')
    .eq('kind', kind).order('created_at', { ascending: false }).then(ok);
