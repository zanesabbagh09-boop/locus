-- Storage: the four buckets and who may touch which files. Every file lives under its owner's folder,
-- "<user id>/…", and only that person may add, replace, list or remove files there.
--   publications  public    each paper's PDF, its versions, and its sync map
--   covers        public    cover images and the photos a published paper shows
--   avatars       public    profile pictures
--   figures       private   images uploaded into a draft (copied to covers when the paper is published)
-- "Public" means anyone with a file's address can fetch it; it doesn't let anyone list or change the bucket.
--
-- New buckets get size and type limits. Buckets that already exist keep their settings (only made public or
-- private as above): check their limits in the dashboard, Storage → each bucket → Edit.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('publications', 'publications', true, 52428800, array['application/pdf', 'application/json']),
  ('covers', 'covers', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp']),
  ('figures', 'figures', false, 10485760, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = excluded.public;

drop policy if exists "locus files: read your own folder" on storage.objects;
create policy "locus files: read your own folder" on storage.objects for select to authenticated
  using (bucket_id in ('publications', 'covers', 'avatars', 'figures') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "locus files: add to your own folder" on storage.objects;
create policy "locus files: add to your own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('publications', 'covers', 'avatars', 'figures') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "locus files: replace in your own folder" on storage.objects;
create policy "locus files: replace in your own folder" on storage.objects for update to authenticated
  using (bucket_id in ('publications', 'covers', 'avatars', 'figures') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('publications', 'covers', 'avatars', 'figures') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "locus files: remove from your own folder" on storage.objects;
create policy "locus files: remove from your own folder" on storage.objects for delete to authenticated
  using (bucket_id in ('publications', 'covers', 'avatars', 'figures') and (storage.foldername(name))[1] = auth.uid()::text);

-- Before applying, look for older, broader rules on these buckets (they'd still let more through, since
-- policies add up):
--   select policyname, cmd, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects';
