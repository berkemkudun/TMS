-- GÜNCELLEME v4 (kullanıcı ayarları)
-- Supabase > SQL Editor > New query > yapıştır > Run

create table if not exists user_settings (
  user_name text primary key,
  email text default '',
  password_hash text,
  updated_at timestamptz default now()
);
alter table user_settings disable row level security;

-- Yorumlar artık kullanılmıyor
drop table if exists comments;
