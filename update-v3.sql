-- GÜNCELLEME v3 (projeler + güverte alanı)
-- Supabase > SQL Editor > New query > yapıştır > Run

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  name text not null,
  boat text default '',
  owner text not null,
  status text default 'devam',        -- devam | tamamlandı
  final_report text,
  completed_at timestamptz
);
alter table projects disable row level security;

alter table reports add column if not exists deck text default '';
alter table reports add column if not exists project_id uuid references projects(id) on delete set null;
