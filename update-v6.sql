-- GÜNCELLEME v6 (admin panel logları + adam-saat)
-- Supabase > SQL Editor > New query > yapıştır > Run

create table if not exists logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  user_name text,
  message text,
  source text
);
alter table logs disable row level security;

alter table projects add column if not exists workers int;
