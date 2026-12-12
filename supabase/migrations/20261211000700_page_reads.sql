-- \locus, the field pages, the profiles and the family trees used to read the whole site in the browser. Now the
-- server reads one snapshot for the map and, for the others, just what each page shows (lib/locus/server.ts):
-- one field's papers and ideas, one person's, one paper's relatives. These are the indexes those reads use.
-- (A paper by slug already has one: the column is unique. What cites a paper uses publications_cites.)

-- A field's papers and ideas, newest first.
create index if not exists publications_by_field on publications (field, published_at desc);
create index if not exists ideas_by_field on ideas (field, created_at desc);

-- One person's papers and ideas, newest first. (The composite index answers everything the one on
-- author_id alone did, so that one goes.)
create index if not exists publications_by_author_date on publications (author_id, published_at desc);
drop index if exists publications_by_author;
create index if not exists ideas_by_author on ideas (author_id, created_at desc);

-- Comments on up to 500 posts, counted in the database (lib/social/comments.ts: commentCountsFor), instead of
-- every comment row sent over to be counted. Comments are public, so this runs as whoever asks.
create or replace function comment_counts(ids uuid[])
returns table (kind text, target_id uuid, n integer)
language sql stable set search_path = public as $$
  select c.kind, c.target_id, count(*)::integer
  from comments c
  where c.target_id = any (ids[1:500])
  group by c.kind, c.target_id
$$;
revoke all on function comment_counts(uuid[]) from public;
grant execute on function comment_counts(uuid[]) to anon, authenticated;
