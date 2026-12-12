-- Unpublishing without deleting: a paper taken down keeps its row, its PDF and its history, and is hidden from
-- everyone but its author until it's published again (publishing it again clears the mark). Used by
-- \settings → "unpublish all my papers". Nothing here deletes anything.
-- Safe to re-run.

alter table publications add column if not exists unpublished_at timestamptz;

-- Hidden from everyone but the author (restrictive: ANDed with "papers: anyone can read").
drop policy if exists "papers: not while unpublished" on publications;
create policy "papers: not while unpublished" on publications as restrictive for select
  using (unpublished_at is null or author_id = auth.uid());

-- Discover's and the map's list of authors to leave out is unchanged; unpublished papers are simply not readable.
-- The dashboard still counts them for their author (paper_stats reads as the definer, by author_id).
