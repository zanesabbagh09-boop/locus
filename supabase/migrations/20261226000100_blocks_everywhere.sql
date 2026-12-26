-- A block now covers referee reports and margin notes too. Until now it covered comments, votes, follows and ideas built
-- on a paper; somebody blocked could still file a public report on your paper and write in its margins.
--
-- Needs 20261213000000_settings.sql (the blocks table and blocked_by). What a person wrote before you blocked them stays:
-- a report can be answered but not taken down by the paper's author, blocked or not.
--
-- Safe to run again: each policy is dropped first.

drop policy if exists "margin notes: not if blocked" on margin_notes;
create policy "margin notes: not if blocked" on margin_notes as restrictive for insert to authenticated
  with check (not blocked_by(post_author('paper', publication_id)));

drop policy if exists "reports: not if blocked" on referee_reports;
create policy "reports: not if blocked" on referee_reports as restrictive for insert to authenticated
  with check (not blocked_by(post_author('paper', publication_id)));

-- (nor rewrite the one they have; the author's own reply is an update too, and nobody blocks themselves)
drop policy if exists "reports: not if blocked (changing)" on referee_reports;
create policy "reports: not if blocked (changing)" on referee_reports as restrictive for update to authenticated
  using (true) with check (not blocked_by(post_author('paper', publication_id)));
