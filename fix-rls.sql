-- RLS düzeltmesi: "new row violates row-level security policy" hatası için
-- Supabase > SQL Editor > New query > yapıştır > Run

-- Fotoğraf bucket'ına anon anahtarla yükleme/okuma/silme izni
create policy "photos_insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'photos');

create policy "photos_select" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'photos');

create policy "photos_update" on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'photos');

create policy "photos_delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'photos');

-- Tabloların RLS'inin kapalı olduğundan emin ol (ilk SQL'i çalıştırmadıysan)
alter table reports disable row level security;
alter table messages disable row level security;
