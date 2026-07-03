-- TMS Raporlar — Supabase kurulum SQL'i
-- Supabase panelinde: SQL Editor > New query > bunu yapıştır > Run

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  owner text not null,
  title text,
  summary text,
  findings jsonb default '[]',
  photos jsonb default '[]',
  shared_with text[] default '{}',
  status text default 'açık'
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  from_user text not null,
  to_user text not null,
  subject text,
  body text,
  read boolean default false
);

-- Basit MVP için RLS kapalı (uygulama şifre korumalı, anon key sadece bu tablolara erişir)
alter table reports disable row level security;
alter table messages disable row level security;

-- Fotoğraf deposu: Storage > New bucket > isim: photos > "Public bucket" işaretle
