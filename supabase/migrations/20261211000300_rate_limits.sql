-- Rate limits, in the database. Nearly every write on locus goes straight from the browser to Supabase (no
-- server of ours in between), so this is the one place a limit can't be walked around. Each limited insert
-- first counts how many of that action the same person did recently; past the limit it fails with a plain
-- message the site shows as it is ("Slow down: …"). The site itself (the service role) is never limited.
--
-- Signing in (the emailed codes) is limited by Supabase Auth, not here: Authentication → Rate Limits in the
-- dashboard (see the hardening report).
--
--   action        limit               on
--   publish       20 a day            new papers
--   republish     60 an hour          changes to a published paper
--   comment       20 per 10 minutes   comments
--   idea          20 an hour          ideas
--   vote          300 per 10 minutes  votes cast or switched
--   report        20 an hour          reports
--   follow        100 an hour         follows
--   read later    300 an hour         bookmarks
--   margin note   30 per 10 minutes   notes in a paper's margins

create table if not exists rate_events (
  user_id uuid not null,
  action text not null,
  at timestamptz not null default now()
);
create index if not exists rate_events_recent on rate_events (user_id, action, at desc);
alter table rate_events enable row level security; -- no policies: nobody reads or writes it through the API
revoke all on rate_events from anon, authenticated;

create or replace function rate_limit(what text, most integer, per interval, plural text) returns void
language plpgsql security definer set search_path = public as $$
declare
  who uuid := auth.uid();
  n integer;
begin
  if who is null then return; end if; -- the site itself, not a person
  -- One person's same action, one at a time, so two inserts at once can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtext(who::text || ':' || what));
  delete from rate_events where user_id = who and action = what and at < now() - per;
  select count(*) into n from rate_events where user_id = who and action = what;
  if n >= most then
    raise exception using
      errcode = 'P0001',
      message = format('Slow down: that''s a lot of %s in a short time. Try again in a little while.', plural),
      hint = 'rate_limited';
  end if;
  insert into rate_events (user_id, action) values (who, what);
end $$;
-- (Supabase grants new functions to the API's roles by default: take that back, so it can't be called directly.)
revoke all on function rate_limit(text, integer, interval, text) from public, anon, authenticated;

-- The trigger: rate_limited('<action>', '<most>', '<per>', '<plural>'). It runs as its owner, so it may call
-- rate_limit; auth.uid() still names whoever made the request.
create or replace function rate_limited() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform rate_limit(tg_argv[0], tg_argv[1]::integer, tg_argv[2]::interval, tg_argv[3]);
  return new;
end $$;
revoke all on function rate_limited() from public, anon, authenticated;

-- Publishing is an upsert, and Postgres runs an insert's triggers even when the upsert turns out to be an update.
-- So "publish" counts only a paper whose id is new (republishing is counted by the update trigger).
create or replace function rate_limited_new_paper() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from publications where id = new.id) then
    perform rate_limit('publish', 20, interval '1 day', 'publishing');
  end if;
  return new;
end $$;
revoke all on function rate_limited_new_paper() from public, anon, authenticated;

drop trigger if exists rate_limit_publish on publications;
create trigger rate_limit_publish before insert on publications
  for each row execute function rate_limited_new_paper();
drop trigger if exists rate_limit_republish on publications;
create trigger rate_limit_republish before update on publications
  for each row execute function rate_limited('republish', '60', '1 hour', 'republishing');
drop trigger if exists rate_limit_comment on comments;
create trigger rate_limit_comment before insert on comments
  for each row execute function rate_limited('comment', '20', '10 minutes', 'comments');
drop trigger if exists rate_limit_idea on ideas;
create trigger rate_limit_idea before insert on ideas
  for each row execute function rate_limited('idea', '20', '1 hour', 'ideas');
drop trigger if exists rate_limit_vote on endorsements;
create trigger rate_limit_vote before insert on endorsements -- (a vote is an upsert: this sees each cast or switch once)
  for each row execute function rate_limited('vote', '300', '10 minutes', 'votes');
drop trigger if exists rate_limit_report on reports;
create trigger rate_limit_report before insert on reports
  for each row execute function rate_limited('report', '20', '1 hour', 'reports');
drop trigger if exists rate_limit_follow on follows;
create trigger rate_limit_follow before insert on follows
  for each row execute function rate_limited('follow', '100', '1 hour', 'follows');
drop trigger if exists rate_limit_save on saves;
create trigger rate_limit_save before insert on saves
  for each row execute function rate_limited('read later', '300', '1 hour', 'bookmarks');
drop trigger if exists rate_limit_margin on margin_notes;
create trigger rate_limit_margin before insert on margin_notes
  for each row execute function rate_limited('margin note', '30', '10 minutes', 'margin notes');
