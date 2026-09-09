-- GÜNCELLEME v8 — TEKLİF (QUOTATION) MODÜLÜ
-- Supabase > SQL Editor > New query > bu dosyayı yapıştır > Run
--
-- Aynı proje hem YÜK LİSTESİ hem TEKLİF FORMU üretebilsin diye
-- mevcut tablolara fiyat ve teklif alanları eklenir.

-- ─────────────────────────────────────────────────────────────
-- 1) CİHAZ KÜTÜPHANESİ — fiyat bilgileri
-- ─────────────────────────────────────────────────────────────
alter table devices add column if not exists list_price numeric;                 -- Satış (liste) fiyatı
alter table devices add column if not exists currency text default 'EUR';        -- EUR | USD | TRY
alter table devices add column if not exists cost_price numeric;                 -- Alış / maliyet
alter table devices add column if not exists supplier_discount numeric;          -- Tedarikçi iskontosu (0–1)
alter table devices add column if not exists supplier text default '';           -- Tedarikçi / distribütör

-- ─────────────────────────────────────────────────────────────
-- 2) PROJELER — teklif başlığı ve ticari koşullar
-- ─────────────────────────────────────────────────────────────
alter table load_projects add column if not exists quote_no text default '';
alter table load_projects add column if not exists customer_title text default '';   -- Teklif başlığındaki müşteri adı
alter table load_projects add column if not exists project_address text default '';
alter table load_projects add column if not exists quote_date date;
alter table load_projects add column if not exists currency text default 'EUR';
alter table load_projects add column if not exists vat_rate numeric default 0.20;
alter table load_projects add column if not exists fx_rate numeric;                  -- 1 EUR = ? TRY
alter table load_projects add column if not exists markup numeric default 0;         -- Genel fiyat farkı (0–1)
alter table load_projects add column if not exists payment_terms text default '';
alter table load_projects add column if not exists quote_notes text default '';
alter table load_projects add column if not exists quote_template_id uuid references excel_templates(id) on delete set null;

-- ─────────────────────────────────────────────────────────────
-- 3) PROJE SATIRLARI — satır bazlı fiyat ve hizmet kalemleri
-- ─────────────────────────────────────────────────────────────
-- unit_price: boşsa cihazın anlık görüntüsündeki (snapshot) fiyat kullanılır.
alter table load_project_items add column if not exists unit_price numeric;
alter table load_project_items add column if not exists line_discount numeric;       -- Satır iskontosu (0–1)
-- Hizmet kalemleri (mühendislik, montaj, programlama) cihaza bağlı değildir.
alter table load_project_items add column if not exists is_service boolean default false;

-- ─────────────────────────────────────────────────────────────
-- 4) TEKLİF ŞABLONLARI
--    excel_templates tablosu hem yük listesi hem teklif şablonu tutar.
-- ─────────────────────────────────────────────────────────────
alter table excel_templates add column if not exists kind text default 'yuk';        -- yuk | teklif
update excel_templates set kind = 'yuk' where kind is null;

-- ─────────────────────────────────────────────────────────────
-- 5) FİRMA BİLGİLERİ (teklif başlığında görünen künye)
-- ─────────────────────────────────────────────────────────────
create table if not exists company_profile (
  id text primary key default 'default',
  updated_at timestamptz default now(),
  title text default 'TMS Teknoloji Yönetim Sistemleri',
  logo_url text,
  branches jsonb default '[]'::jsonb,   -- [{name, address, phone}]
  footer_note text default ''
);
alter table company_profile disable row level security;

insert into company_profile (id, title, branches)
values (
  'default',
  'TMS Teknoloji Yönetim Sistemleri',
  '[
    {"name":"TMS TEKNOLOJİ","address":"Ataşehir Mah. 8001/3 sk. No:22 D:2 Alsancak – Konak/İZMİR","phone":"0090 530 386 55 74"},
    {"name":"TMS MARINE","address":"Asbaş T3 Binası Kat 1 No: 6 No:53 D:1/D:2 Çiğli/İzmir - TURKEY","phone":"0090 542 502 36 40"},
    {"name":"TMS STORE","address":"Kültür Mah. 1378 Sk. Serbest Bölge Antalya","phone":"0090 232 502 36 37"}
  ]'::jsonb
)
on conflict (id) do nothing;
