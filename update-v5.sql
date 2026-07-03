-- GÜNCELLEME v5 (mesajlar: taslak + silme)
-- Supabase > SQL Editor > New query > yapıştır > Run

alter table messages add column if not exists draft boolean default false;
alter table messages add column if not exists deleted_by text[] default '{}';
