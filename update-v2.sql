-- GÜNCELLEME SQL'i (yeni özellikler için)
-- Supabase > SQL Editor > New query > yapıştır > Run

alter table reports add column if not exists boat text default '';
alter table reports add column if not exists location text default '';
alter table reports add column if not exists share_token text;

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  report_id uuid references reports(id) on delete cascade,
  author text not null,
  body text not null
);

alter table comments disable row level security;
