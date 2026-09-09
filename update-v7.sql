-- GÜNCELLEME v7 — PROJE YÜK LİSTESİ MODÜLÜ
-- Supabase > SQL Editor > New query > bu dosyayı yapıştır > Run
--
-- Bu modül; merkezî cihaz kütüphanesi, mahal kütüphanesi, proje yük listeleri
-- ve Excel şablonları için gereken tabloları oluşturur.

-- ─────────────────────────────────────────────────────────────
-- 1) CİHAZ KÜTÜPHANESİ
-- ─────────────────────────────────────────────────────────────
create table if not exists devices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),

  brand text default '',                 -- Marka
  model text default '',                 -- Model / ürün kodu
  name text default '',                  -- Cihaz adı / açıklaması
  category text default '',              -- Cihaz tipi (Speaker, Amplifier, Switch...)
  photo_url text,                        -- Fotoğraf (Supabase Storage public URL)

  width_mm numeric,                      -- En (mm)
  depth_mm numeric,                      -- Boy / derinlik (mm)
  height_mm numeric,                     -- Yükseklik (mm)
  weight_kg numeric,                     -- Ağırlık (kg)
  dimensions_text text default '',        -- Serbest ölçü metni (Excel'e birebir yazılır)

  power_w numeric,                       -- Elektriksel yük (W)
  voltage_v numeric,                     -- Gerilim (V)
  current_a numeric,                     -- Akım (A)
  phase text default '1F',               -- 1F | 3F | DC | POE | PASIF
  power_factor numeric,                  -- Güç katsayısı (cos φ)
  supply_text text default '',            -- Besleme serbest metni
  load_text text default '',              -- Yük serbest metni

  specs jsonb default '[]'::jsonb,        -- Diğer teknik bilgiler [{k,v}]
  notes text default '',
  archived boolean default false
);

create index if not exists devices_brand_idx on devices (brand);
create index if not exists devices_category_idx on devices (category);
alter table devices disable row level security;

-- ─────────────────────────────────────────────────────────────
-- 2) MAHAL KÜTÜPHANESİ (tekrar kullanılabilir mahal adları)
-- ─────────────────────────────────────────────────────────────
create table if not exists load_locations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  name text not null,                    -- MAIN SALOON, MASTER CABIN...
  code text default '',
  category text default '',              -- Ör. İç Mahal / Dış Mahal / Teknik Hacim
  sort_order int default 0
);
alter table load_locations disable row level security;

-- ─────────────────────────────────────────────────────────────
-- 3) EXCEL ŞABLONLARI
-- ─────────────────────────────────────────────────────────────
create table if not exists excel_templates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  name text not null,
  source_filename text default '',
  spec jsonb not null,                   -- Çıkarılan biçim tarifi
  is_default boolean default false,
  owner text default ''
);
alter table excel_templates disable row level security;

-- ─────────────────────────────────────────────────────────────
-- 4) YÜK LİSTESİ PROJELERİ
-- ─────────────────────────────────────────────────────────────
create table if not exists load_projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  name text not null,                    -- Proje adı (KANDO 110)
  client text default '',                -- Müşteri / tersane
  boat text default '',                  -- Tekne / villa
  project_code text default '',
  description text default '',
  status text default 'devam',           -- devam | tamamlandı | arşiv
  template_id uuid references excel_templates(id) on delete set null,
  sheet_title text default '',           -- Excel sayfa adı override
  owner text default ''
);
alter table load_projects disable row level security;

-- ─────────────────────────────────────────────────────────────
-- 5) PROJE MAHALLERİ
-- ─────────────────────────────────────────────────────────────
create table if not exists load_project_rooms (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  project_id uuid references load_projects(id) on delete cascade,
  name text not null,
  note text default '',
  sort_order int default 0
);
create index if not exists lpr_project_idx on load_project_rooms (project_id);
alter table load_project_rooms disable row level security;

-- ─────────────────────────────────────────────────────────────
-- 6) PROJE SATIRLARI  (CİHAZ ANLIK GÖRÜNTÜSÜ / SNAPSHOT)
--    snapshot: cihaz projeye eklendiği ANDAKİ tüm bilgileri tutar.
--    Kütüphanedeki cihaz sonradan değişse bile proje kaydı bozulmaz.
-- ─────────────────────────────────────────────────────────────
create table if not exists load_project_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  project_id uuid references load_projects(id) on delete cascade,
  room_id uuid references load_project_rooms(id) on delete cascade,
  device_id uuid references devices(id) on delete set null,
  qty numeric default 1,
  snapshot jsonb not null default '{}'::jsonb,
  snapshot_at timestamptz default now(),
  note text default '',
  sort_order int default 0
);
create index if not exists lpi_project_idx on load_project_items (project_id);
create index if not exists lpi_room_idx on load_project_items (room_id);
alter table load_project_items disable row level security;
