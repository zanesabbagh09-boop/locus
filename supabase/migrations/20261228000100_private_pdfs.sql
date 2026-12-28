-- Papers' PDFs, private. A PDF, its earlier versions and its line map open only while their paper does: an unpublished
-- paper's, or a deleted account's, open for nobody else, whoever kept the address.
--
-- RUN THIS AFTER the site that asks for PDFs at /file/… is live (app/file). The site before it links straight to storage,
-- and every PDF on it would stop opening. Links people copied straight to storage stop working too; /p/<paper>.pdf goes on.
-- To undo: update storage.buckets set public = true where id = 'publications';
-- (Running 20261211000100_storage.sql again makes the bucket public again: run this one after it.)
-- Safe to run again.

-- Whose file is it? "<writer>/<paper>.pdf", "<writer>/<paper>.v2.pdf" or "<writer>/<paper>.sync.json". Yes if it's yours, or
-- if you can read that paper (this runs as whoever is asking, so the rules on publications decide).
create or replace function may_read_paper_file(file text) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select split_part(file, '/', 1) = auth.uid()::text or exists (
    select 1 from publications p
    where p.id = (substring(file from '^[0-9a-f-]{36}/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\.v[0-9]+)?\.(?:pdf|sync\.json)$'))::uuid
      and p.author_id::text = split_part(file, '/', 1))
$$;
revoke all on function may_read_paper_file(text) from public;
grant execute on function may_read_paper_file(text) to anon, authenticated;

drop policy if exists "locus files: a paper's, with the paper" on storage.objects;
create policy "locus files: a paper's, with the paper" on storage.objects for select to anon, authenticated
  using (bucket_id = 'publications' and may_read_paper_file(name));
-- …and nothing wider, whatever older rule is on the bucket (rules add up; a restrictive one doesn't).
drop policy if exists "locus files: a paper's, never without it" on storage.objects;
create policy "locus files: a paper's, never without it" on storage.objects as restrictive for select to anon, authenticated
  using (bucket_id <> 'publications' or may_read_paper_file(name));

update storage.buckets set public = false where id = 'publications';
