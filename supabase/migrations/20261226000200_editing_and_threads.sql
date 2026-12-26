-- Four things people asked for that the database has to agree to. Each part stands on its own.
--
--   1. Comments and ideas can be edited by whoever wrote them. Only the words change, and when they last did is kept
--      (edited_at), so the site can say "edited". A referee report can be changed until the paper's author has answered.
--   2. A block, and "nobody may build on my work", now also cover ideas built on an idea. (Such an idea names the other
--      one in its last line, \buildson{<id>}: lib/ideas/index.ts.)
--   3. Margin notes and referee reports can be reported.
--   4. A paper can't claim somebody else's draft. (Anyone could publish a row carrying your draft's id.)
--
-- Needs 20261213000000_settings.sql (blocks, blocked_by, post_author). Nothing already stored is changed.
-- Safe to run again: columns are added if missing, functions replaced, policies and triggers dropped first.

-- 1. Editing --------------------------------------------------------------------------------------------------------
alter table comments add column if not exists edited_at timestamptz;
alter table ideas add column if not exists edited_at timestamptz;

create or replace function only_words_change() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  words text := new.body;
begin
  if auth.uid() is null then return new; end if;   -- the site itself, or you in the SQL editor
  new := old;                                      -- whatever else was sent is put back
  new.body := words;
  if words is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
revoke all on function only_words_change() from public, anon, authenticated;
drop trigger if exists only_words_change on comments;
create trigger only_words_change before update on comments for each row execute function only_words_change();
drop trigger if exists only_words_change on ideas;
create trigger only_words_change before update on ideas for each row execute function only_words_change();

drop policy if exists "comments: change your own" on comments;
create policy "comments: change your own" on comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
drop policy if exists "comments: not if blocked (changing)" on comments;
create policy "comments: not if blocked (changing)" on comments as restrictive for update to authenticated
  using (true) with check (not blocked_by(post_author(kind, target_id)));
drop policy if exists "ideas: change your own" on ideas;
create policy "ideas: change your own" on ideas for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
revoke update on comments, ideas from anon;
grant update on comments, ideas to authenticated;

-- (an edit counts against the same limits as posting)
drop trigger if exists rate_limit_comment_edit on comments;
create trigger rate_limit_comment_edit before update on comments
  for each row execute function rate_limited('comment edit', '60', '10 minutes', 'edits');
drop trigger if exists rate_limit_idea_edit on ideas;
create trigger rate_limit_idea_edit before update on ideas
  for each row execute function rate_limited('idea edit', '60', '1 hour', 'edits');

-- A report that's been answered stays as it was answered.
create or replace function answered_report_stays() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.uid() = old.referee_id and old.reply is not null
     and (new.verdict, new.summary, new.concerns) is distinct from (old.verdict, old.summary, old.concerns) then
    raise exception using errcode = 'P0001', message = 'The author has answered this report, so it stays as it is.';
  end if;
  return new;
end $$;
revoke all on function answered_report_stays() from public, anon, authenticated;
drop trigger if exists answered_report_stays on referee_reports;
create trigger answered_report_stays before update on referee_reports for each row execute function answered_report_stays();

-- 2. Ideas built on ideas ---------------------------------------------------------------------------------------------
create or replace function may_build_on_idea(words text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (
    select 1 from ideas i
    left join user_settings s on s.user_id = i.author_id
    where i.id = (substring(words from '\\buildson\{([0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})\}\s*$'))::uuid
      and i.author_id <> auth.uid()
      and (coalesce(s.allow_build_on, true) = false
           or exists (select 1 from blocks b where b.blocker_id = i.author_id and b.blocked_id = auth.uid()))
  )
$$;
revoke all on function may_build_on_idea(text) from public, anon, authenticated;
grant execute on function may_build_on_idea(text) to authenticated;
drop policy if exists "ideas: build on an idea only where allowed" on ideas;
create policy "ideas: build on an idea only where allowed" on ideas as restrictive for insert to authenticated
  with check (may_build_on_idea(body));
-- (nor by posting first and naming the other idea afterwards; an idea already built on one can still be edited)
create or replace function same_thread() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  line constant text := '\\buildson\{[0-9a-fA-F-]{36}\}\s*$';
begin
  if auth.uid() is not null and btrim(coalesce(substring(new.body from line), '')) is distinct from btrim(coalesce(substring(old.body from line), '')) then
    raise exception using errcode = 'P0001', message = 'What an idea builds on can''t be changed.';
  end if;
  return new;
end $$;
revoke all on function same_thread() from public, anon, authenticated;
drop trigger if exists same_thread on ideas;
create trigger same_thread before update on ideas for each row execute function same_thread();

-- 3. Reporting margin notes and referee reports ----------------------------------------------------------------------
do $$
declare c record;
begin
  -- whatever the check on "kind" is called here, it's replaced by one that knows the two new kinds
  for c in select conname from pg_constraint
           where conrelid = 'public.reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) ~ '\mkind\M' loop
    execute format('alter table public.reports drop constraint %I', c.conname);
  end loop;
end $$;
alter table reports add constraint reports_kind_check
  check (kind in ('publication', 'idea', 'comment', 'margin note', 'referee report'));

-- 4. Somebody else's draft -------------------------------------------------------------------------------------------
create or replace function own_draft_only() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or new.document_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.document_id is not distinct from old.document_id then return new; end if;
  -- (a draft that's gone, or was never saved, is nobody's: that's allowed, as it always was)
  -- (the live table was made by hand: whichever name its owner column has; if it has none of these, nothing is refused)
  if exists (
    select 1 from documents d
    where d.id::text = new.document_id::text
      and coalesce(to_jsonb(d) ->> 'owner_id', to_jsonb(d) ->> 'user_id', to_jsonb(d) ->> 'author_id', auth.uid()::text) <> auth.uid()::text
  ) then
    raise exception using errcode = '42501', message = 'That draft isn''t yours.';
  end if;
  return new;
end $$;
revoke all on function own_draft_only() from public, anon, authenticated;
drop trigger if exists own_draft_only on publications;
create trigger own_draft_only before insert or update on publications for each row execute function own_draft_only();
