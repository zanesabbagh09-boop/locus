-- Row-level security on the core tables: who may read and write which rows, in one place.
--
-- The rule of thumb:
--   drafts (documents)       only their owner, for everything
--   papers, ideas, profiles  anyone reads; only the owner writes
--   comments, follows        anyone reads; you write only as yourself; a post's author may remove comments on it
--   votes (endorsements)     you see and change only your own; the counts come from post_votes() (…_votes.sql)
--   reports                  you can file one as yourself; nobody reads them through the site
--
-- IMPORTANT, before applying to the live database: this file first DROPS EVERY EXISTING POLICY on these eight
-- tables (they were made by hand in the dashboard, so nobody knows quite what's there), then writes the full set.
-- Save what's there first, so it can be compared or put back:
--   select tablename, policyname, cmd, roles, qual, with_check from pg_policies
--   where schemaname = 'public' and tablename in
--     ('profiles','documents','publications','ideas','follows','comments','endorsements','reports');
--
-- The other tables (problems, journals, lists, the gazette, …) already had their policies in their own migrations;
-- the audit found them sound, so they're unchanged.

-- A table's owner column: the uuid column that defaults to auth.uid(), or the given name if none does. (The live
-- reports table's column name isn't written down anywhere; this finds it rather than guess.)
create or replace function pg_temp.owner_column(t text, fallback text) returns text language sql as $$
  select coalesce(
    (select column_name::text from information_schema.columns
      where table_schema = 'public' and table_name = t and data_type = 'uuid' and column_default ilike '%auth.uid()%'
      order by ordinal_position limit 1),
    fallback)
$$;

do $$
declare
  t text;
  p record;
begin
  foreach t in array array['profiles','documents','publications','ideas','follows','comments','endorsements','reports'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    -- Nobody signed out writes anything; signed-in people write only what a policy below allows.
    execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
  end loop;
end $$;

-- Profiles ----------------------------------------------------------------------------------------------------
create policy "profiles: anyone can read" on profiles for select using (true);
create policy "profiles: make your own" on profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles: change your own" on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select on profiles to anon, authenticated;
grant insert, update on profiles to authenticated;

-- Drafts: the owner only. (The editor lists drafts without filtering by owner; this is what keeps them private.)
do $$
declare o text := pg_temp.owner_column('documents', 'owner_id');
begin
  execute format('create policy "drafts: only their owner reads" on documents for select to authenticated using (%I = auth.uid())', o);
  execute format('create policy "drafts: only their owner writes" on documents for insert to authenticated with check (%I = auth.uid())', o);
  execute format('create policy "drafts: only their owner changes" on documents for update to authenticated using (%I = auth.uid()) with check (%I = auth.uid())', o, o);
  execute format('create policy "drafts: only their owner deletes" on documents for delete to authenticated using (%I = auth.uid())', o);
end $$;
revoke select on documents from anon;
grant select, insert, update, delete on documents to authenticated;

-- Published papers: public to read; their author publishes, republishes, changes the cover, and unpublishes.
create policy "papers: anyone can read" on publications for select using (true);
create policy "papers: publish your own" on publications for insert to authenticated with check (author_id = auth.uid());
create policy "papers: change your own" on publications for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "papers: unpublish your own" on publications for delete to authenticated using (author_id = auth.uid());
grant select on publications to anon, authenticated;
grant insert, update, delete on publications to authenticated;

-- Ideas ------------------------------------------------------------------------------------------------------
create policy "ideas: anyone can read" on ideas for select using (true);
create policy "ideas: post as yourself" on ideas for insert to authenticated with check (author_id = auth.uid());
create policy "ideas: delete your own" on ideas for delete to authenticated using (author_id = auth.uid());
grant select on ideas to anon, authenticated;
grant insert, delete on ideas to authenticated;

-- Follows ----------------------------------------------------------------------------------------------------
create policy "follows: anyone can read" on follows for select using (true);
create policy "follows: follow as yourself" on follows for insert to authenticated with check (follower_id = auth.uid());
create policy "follows: unfollow as yourself" on follows for delete to authenticated using (follower_id = auth.uid());
grant select on follows to anon, authenticated;
grant insert, delete on follows to authenticated;

-- Comments: write as yourself; remove your own, or any on a post that's yours. --------------------------------
create policy "comments: anyone can read" on comments for select using (true);
create policy "comments: write as yourself" on comments for insert to authenticated with check (author_id = auth.uid());
create policy "comments: remove your own, or any on your post" on comments for delete to authenticated using (
  author_id = auth.uid()
  or (kind = 'paper' and exists (select 1 from publications p where p.id = target_id and p.author_id = auth.uid()))
  or (kind = 'idea' and exists (select 1 from ideas i where i.id = target_id and i.author_id = auth.uid()))
);
grant select on comments to anon, authenticated;
grant insert, delete on comments to authenticated;

-- Votes: private rows. You see, cast, switch and take back only your own; everyone sees the totals. -----------
create policy "votes: see your own" on endorsements for select to authenticated using (user_id = auth.uid());
create policy "votes: cast as yourself" on endorsements for insert to authenticated with check (user_id = auth.uid());
create policy "votes: switch your own" on endorsements for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "votes: take back your own" on endorsements for delete to authenticated using (user_id = auth.uid());
revoke select on endorsements from anon;
grant select, insert, update, delete on endorsements to authenticated;

-- Reports: file one as yourself. No select policy: nobody reads them through the site (moderators use the
-- dashboard, which goes past these rules).
do $$
declare o text := pg_temp.owner_column('reports', 'reporter_id');
begin
  execute format('create policy "reports: file as yourself" on reports for insert to authenticated with check (%I = auth.uid())', o);
end $$;
revoke select, update, delete on reports from anon, authenticated;
grant insert on reports to authenticated;
