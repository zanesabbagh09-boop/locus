# MIGRATIONS-TODO: SQL the live database is missing

Never run by me. Read-only probes of the live API (a zero-row select per table and column, with the public key) on 2026-12-21 found these missing; everything in the other migrations is there. Run them **in this order** in Supabase's SQL editor, each whole.

Every file here is checked by `npm run test:db` (PGlite in memory, never the live database): each migration applied to an empty database, then all of them again (safe to re-run), then over a copy shaped like the hand-made live one. 200 checks pass.

| # | file | what errors today | safe to re-run |
|---|---|---|---|
| 1 | `20261206000000_photos.sql` | `publications.photos` 400 on every paper read that asks for photos. | yes |
| 2 | `20261207000000_field_colors.sql` | `profiles.field_colors` 400 when `\settings` reads your field colors. | yes |
| 3 | `20261213000000_settings.sql` | `rpc/hidden_authors` 404, `rpc/public_prefs` 404, `publications.license` 400; also `user_settings`, `mutes`, `blocks`, `account_deletions` (404) and `profiles.username` (400). | yes |
| 4 | `20261213000100_paper_stats.sql` | `paper_events` 404 (so `/api/track` counts nothing), `follows.source_paper` 400, `rpc/paper_stats`, `paper_sources`, `paper_days`, `stats_since` 404. | yes |
| 5 | `20261213000200_unpublish.sql` | `publications.unpublished_at` 400: one per fresh tab, on every page that lists papers (the site then remembers it's missing for 10 minutes). | yes |
| 6 | `20261221000000_limits.sql` | nothing errors today: this is new, from the security audit (queue item 2). | yes |
| 7 | `20261226000000_signed_names.sql` | nothing errors: ideas, margin notes and reports already posted carry the first half of their writer's email, and any name can be sent with one. **Run this one first if you only run one.** It doesn't need the others. | yes |
| 8 | `20261226000100_blocks_everywhere.sql` | nothing errors: somebody blocked can still file reports and write margin notes. Needs 3. | yes |
| 9 | `20261226000200_editing_and_threads.sql` | `comments.edited_at` and `ideas.edited_at` 400, once per fresh tab (the site then remembers for 10 minutes). Needs 3. | yes |
| 10 | `20261226000300_real_dates.sql` | nothing errors: a request made by hand can date an idea 2099, and it then stays at the top of Discover. Doesn't need the others. | yes |
| 11 | `20261228000000_erase_accounts.sql` | the daily timer (`/api/account/erase`) erases nobody. Needs 3 and `20261211000400_delete_account.sql`. | yes |
| 12 | `20261228000100_private_pdfs.sql` | nothing errors. **Run this one only after the site with `/file/…` is live**: the site before it links straight to storage, and its PDFs would stop opening. | yes |

One thing to know before 3 (`settings.sql`): it adds restrictive policies to publications, ideas, comments and profiles. They only hide someone who is in `account_deletions`, which is empty, so nothing disappears when it runs.

## 1. `supabase/migrations/20261206000000_photos.sql`

**errors today:** `publications.photos` 400 on every paper read that asks for photos.

**what it fixes:** Discover and the paper page show a paper's photos (and the featured one); publishing keeps them. Until then the site reads without the column and drops photos.

**safe to re-run:** yes: `add column if not exists`.

```sql
-- Photos on Discover: the uploaded images a published paper uses, and which one the author featured.
-- Run once in Supabase's SQL editor. Until it's run, publishing and Discover simply go on without photos.
--
-- Each entry: { "path": "<user id>/<publication id>/<image name>", "caption": "…", "featured": true|false }.
-- The files are public copies in the "covers" bucket (the author's own folder), made when the paper is published
-- (lib/publications/index.ts: publishDocument) and removed when it's unpublished or stops using them.

alter table publications add column if not exists photos jsonb not null default '[]'::jsonb;
```

## 2. `supabase/migrations/20261207000000_field_colors.sql`

**errors today:** `profiles.field_colors` 400 when `\settings` reads your field colors.

**what it fixes:** Each person's own field colors (`\settings` → `\fieldcolors`) are kept across devices instead of in one browser.

**safe to re-run:** yes: `add column if not exists`.

```sql
-- Each person's own field colors (\settings → \fieldcolors): { "mathematics": "#ff0000", … }, one pick per field
-- they changed. Only they see them; the site derives a night and a day version from each pick.
alter table profiles add column if not exists field_colors jsonb;
```

## 3. `supabase/migrations/20261213000000_settings.sql`

**errors today:** `rpc/hidden_authors` 404, `rpc/public_prefs` 404, `publications.license` 400; also `user_settings`, `mutes`, `blocks`, `account_deletions` (404) and `profiles.username` (400).

**what it fixes:** All of `\settings` that is stored: settings rows, muting and blocking (checked by the database on comments, votes, follows and build-ons), usernames, a license on papers, and soft account deletion (hidden at once; `/api/account/delete` answers "isn't set up" until this runs). hidden_authors and public_prefs are what Discover and profiles call on every load; they 404 today.

**safe to re-run:** yes: every create is `if not exists` / `or replace`, every policy is dropped first (`test:db` runs it twice).

```sql
-- Settings that change what the site does: one row of typed settings per person, muted words and accounts, blocked
-- accounts, usernames, a license on papers, and deleting an account softly (hidden at once, purged later).
--
--   user_settings      owner-only. The few settings other people's actions depend on (who may comment, whether
--                      upvotes and the calendar show, whether you're on discover, whether others may build on
--                      your papers, whether search engines index your profile) are read through
--                      public_prefs(), which hands back only those, never the rest of the row.
--   mutes, blocks      owner-only. Blocks are also checked by the database on every comment, reply, vote, follow
--                      and idea that builds on a paper (restrictive policies, so they hold whatever else is there).
--   account_deletions  written only by the site's server. While someone is in it, their profile, papers, ideas
--                      and comments are hidden from everyone (restrictive policies again). Nothing is deleted:
--                      the real purge is delete_account(uid), run later by a job.
--
-- Safe to re-run: every create is "if not exists" or "or replace", and every policy is dropped first.

-- Settings --------------------------------------------------------------------------------------------------------
create table if not exists user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- writing
  default_author text check (char_length(default_author) <= 200),
  default_design jsonb,                                         -- a DesignSettings object (lib/design); null: the site's
  default_field text check (char_length(default_field) <= 60),
  default_license text not null default 'cc-by-4.0' check (default_license in ('cc-by-4.0', 'cc-by-nc-4.0', 'all-rights-reserved')),
  editor_font_size smallint not null default 14 check (editor_font_size between 10 and 24),
  editor_wrap boolean not null default true,
  -- the bell: which kinds of notification show
  notify_upvotes boolean not null default true,
  notify_comments boolean not null default true,
  notify_replies boolean not null default true,
  notify_referee boolean not null default true,
  notify_follows boolean not null default true,
  notify_buildon boolean not null default true,
  notify_cites boolean not null default true,
  -- the same, by email (a daily digest; off unless turned on)
  email_upvotes boolean not null default false,
  email_comments boolean not null default false,
  email_replies boolean not null default false,
  email_referee boolean not null default false,
  email_follows boolean not null default false,
  email_buildon boolean not null default false,
  email_cites boolean not null default false,
  emailed_until timestamptz,                                    -- the digest's high-water mark (server only)
  -- feed
  feed_fields text[] not null default '{}',                      -- empty: every field
  -- privacy
  who_can_comment text not null default 'everyone' check (who_can_comment in ('everyone', 'following', 'nobody')),
  show_upvotes boolean not null default false,
  show_calendar boolean not null default true,
  discoverable boolean not null default true,
  allow_build_on boolean not null default true,
  indexable boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table user_settings enable row level security;
drop policy if exists "settings: read your own" on user_settings;
drop policy if exists "settings: make your own" on user_settings;
drop policy if exists "settings: change your own" on user_settings;
create policy "settings: read your own" on user_settings for select to authenticated using (user_id = auth.uid());
create policy "settings: make your own" on user_settings for insert to authenticated with check (user_id = auth.uid());
create policy "settings: change your own" on user_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on user_settings from anon, authenticated;
grant select, insert on user_settings to authenticated;
-- Everything but the digest's mark, which only the server moves.
grant update (default_author, default_design, default_field, default_license, editor_font_size, editor_wrap,
  notify_upvotes, notify_comments, notify_replies, notify_referee, notify_follows, notify_buildon, notify_cites,
  email_upvotes, email_comments, email_replies, email_referee, email_follows, email_buildon, email_cites,
  feed_fields, who_can_comment, show_upvotes, show_calendar, discoverable, allow_build_on, indexable, updated_at)
  on user_settings to authenticated;

-- The settings other people's pages and actions depend on, for up to 500 people. Someone with no row gets the
-- defaults. Only these columns, never the rest of the row.
create or replace function public_prefs(ids uuid[])
returns table (user_id uuid, who_can_comment text, show_upvotes boolean, show_calendar boolean, discoverable boolean, allow_build_on boolean, indexable boolean)
language sql stable security definer set search_path = public as $$
  select i.id,
         coalesce(s.who_can_comment, 'everyone'), coalesce(s.show_upvotes, false), coalesce(s.show_calendar, true),
         coalesce(s.discoverable, true), coalesce(s.allow_build_on, true), coalesce(s.indexable, true)
  from unnest(ids[1:500]) as i(id)
  left join user_settings s on s.user_id = i.id
$$;
revoke all on function public_prefs(uuid[]) from public, anon, authenticated;
grant execute on function public_prefs(uuid[]) to anon, authenticated;

-- Muted words and accounts ------------------------------------------------------------------------------------------
create table if not exists mutes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  word text check (char_length(word) between 1 and 80),
  account_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((word is null) <> (account_id is null))                -- one or the other
);
create unique index if not exists mutes_one_word on mutes (owner_id, lower(word)) where word is not null;
create unique index if not exists mutes_one_account on mutes (owner_id, account_id) where account_id is not null;
alter table mutes enable row level security;
drop policy if exists "mutes: read your own" on mutes;
drop policy if exists "mutes: add your own" on mutes;
drop policy if exists "mutes: remove your own" on mutes;
create policy "mutes: read your own" on mutes for select to authenticated using (owner_id = auth.uid());
create policy "mutes: add your own" on mutes for insert to authenticated with check (owner_id = auth.uid());
create policy "mutes: remove your own" on mutes for delete to authenticated using (owner_id = auth.uid());
revoke all on mutes from anon, authenticated;
grant select, insert, delete on mutes to authenticated;

-- Blocked accounts --------------------------------------------------------------------------------------------------
create table if not exists blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_by_blocked on blocks (blocked_id);
alter table blocks enable row level security;
drop policy if exists "blocks: read your own" on blocks;
drop policy if exists "blocks: block as yourself" on blocks;
drop policy if exists "blocks: unblock as yourself" on blocks;
create policy "blocks: read your own" on blocks for select to authenticated using (blocker_id = auth.uid());
create policy "blocks: block as yourself" on blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "blocks: unblock as yourself" on blocks for delete to authenticated using (blocker_id = auth.uid());
revoke all on blocks from anon, authenticated;
grant select, insert, delete on blocks to authenticated;

-- Has `owner` blocked the signed-in person? (Runs as the table's owner: blocks are private rows.)
create or replace function blocked_by(owner uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where blocker_id = owner and blocked_id = auth.uid())
$$;
revoke all on function blocked_by(uuid) from public, anon, authenticated;
grant execute on function blocked_by(uuid) to authenticated;

-- Whose post is this? (papers and ideas; null when there's no such post)
create or replace function post_author(post_kind text, post_id uuid)
returns uuid
language sql stable security definer set search_path = public as $$
  select case post_kind
    when 'paper' then (select author_id from publications where id = post_id)
    when 'idea' then (select author_id from ideas where id = post_id)
  end
$$;
revoke all on function post_author(text, uuid) from public, anon, authenticated;
grant execute on function post_author(text, uuid) to authenticated;

-- May the signed-in person comment on this post (and reply under it)? Not if its author blocked them; and as the
-- author chose: everyone, only people the author follows, or nobody. The author can always comment on their own.
create or replace function may_comment(post_kind text, post_id uuid, parent uuid)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  author uuid := post_author(post_kind, post_id);
  rule text;
begin
  -- a reply: not under a comment whose writer blocked you (even on your own post)
  if parent is not null and exists (
    select 1 from comments c join blocks b on b.blocker_id = c.author_id and b.blocked_id = auth.uid() where c.id = parent
  ) then return false; end if;
  if author is null then return true; end if;                  -- no such post: the other rules decide
  if author = auth.uid() then return true; end if;
  if exists (select 1 from blocks where blocker_id = author and blocked_id = auth.uid()) then return false; end if;
  select who_can_comment into rule from user_settings where user_id = author;
  return case coalesce(rule, 'everyone')
    when 'everyone' then true
    when 'following' then exists (select 1 from follows where follower_id = author and followee_id = auth.uid())
    else false
  end;
end $$;
revoke all on function may_comment(text, uuid, uuid) from public, anon, authenticated;
grant execute on function may_comment(text, uuid, uuid) to authenticated;

-- The checks, as restrictive policies: they're ANDed with whatever permissive policies the tables have, so they
-- hold even if the live tables carry policies nobody wrote down.
drop policy if exists "comments: as the post's author allows" on comments;
create policy "comments: as the post's author allows" on comments as restrictive for insert to authenticated
  with check (may_comment(kind, target_id, reply_to));

drop policy if exists "votes: not if blocked" on endorsements;
create policy "votes: not if blocked" on endorsements as restrictive for insert to authenticated
  with check (not blocked_by(post_author(kind, target_id::uuid)));
drop policy if exists "votes: not if blocked (switching)" on endorsements;
create policy "votes: not if blocked (switching)" on endorsements as restrictive for update to authenticated
  using (true) with check (not blocked_by(post_author(kind, target_id::uuid)));

drop policy if exists "follows: not if blocked" on follows;
create policy "follows: not if blocked" on follows as restrictive for insert to authenticated
  with check (not blocked_by(followee_id));

-- An idea that builds on a paper: only if the paper's author allows it and hasn't blocked you.
create or replace function may_build_on(paper uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select paper is null or not exists (
    select 1 from publications p
    left join user_settings s on s.user_id = p.author_id
    where p.id = paper and p.author_id <> auth.uid()
      and (coalesce(s.allow_build_on, true) = false
           or exists (select 1 from blocks b where b.blocker_id = p.author_id and b.blocked_id = auth.uid()))
  )
$$;
revoke all on function may_build_on(uuid) from public, anon, authenticated;
grant execute on function may_build_on(uuid) to authenticated;
drop policy if exists "ideas: build on only where allowed" on ideas;
create policy "ideas: build on only where allowed" on ideas as restrictive for insert to authenticated
  with check (may_build_on(builds_on));

-- Upvotes someone chose to show on their profile (papers only, newest first); nothing if they didn't.
create or replace function shown_upvotes(uid uuid)
returns table (paper_id uuid, at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.target_id::uuid, e.created_at
  from endorsements e
  join user_settings s on s.user_id = uid and s.show_upvotes
  where e.user_id = uid and e.kind = 'paper' and e.value = 1
  order by e.created_at desc
  limit 200
$$;
revoke all on function shown_upvotes(uuid) from public, anon, authenticated;
grant execute on function shown_upvotes(uuid) to anon, authenticated;

-- Usernames ---------------------------------------------------------------------------------------------------------
-- /u/<username> as well as /u/<id>. Lowercase letters, digits and _, 3 to 30; one per name.
alter table profiles add column if not exists username text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_username_shape') then
    alter table profiles add constraint profiles_username_shape check (username ~ '^[a-z0-9_]{3,30}$');
  end if;
end $$;
create unique index if not exists profiles_username_unique on profiles (username) where username is not null;

-- A license on papers -----------------------------------------------------------------------------------------------
-- Shown on the paper's page. Null for papers published before this (they show none).
alter table publications add column if not exists license text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.publications'::regclass and conname = 'publications_license_known') then
    alter table publications add constraint publications_license_known check (license is null or license in ('cc-by-4.0', 'cc-by-nc-4.0', 'all-rights-reserved'));
  end if;
end $$;

-- Deleting an account, softly ---------------------------------------------------------------------------------------
create table if not exists account_deletions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table account_deletions enable row level security;    -- no policies: only the server (service role) touches it
revoke all on account_deletions from anon, authenticated;

-- Is this account being deleted?
create or replace function is_deleted(uid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from account_deletions where user_id = uid)
$$;
revoke all on function is_deleted(uuid) from public, anon, authenticated;
grant execute on function is_deleted(uuid) to anon, authenticated;

-- Hidden from everyone at once (the person included: they're signed out and can't sign back in).
drop policy if exists "profiles: not while being deleted" on profiles;
create policy "profiles: not while being deleted" on profiles as restrictive for select using (not is_deleted(id));
drop policy if exists "papers: not while being deleted" on publications;
create policy "papers: not while being deleted" on publications as restrictive for select using (not is_deleted(author_id));
drop policy if exists "ideas: not while being deleted" on ideas;
create policy "ideas: not while being deleted" on ideas as restrictive for select using (not is_deleted(author_id));
drop policy if exists "comments: not while being deleted" on comments;
create policy "comments: not while being deleted" on comments as restrictive for select using (not is_deleted(author_id));

-- Who discover leaves out: people who turned "show you on discover" off, and accounts being deleted. (Their papers
-- still open from a link, unless the account is being deleted: see above.)
create or replace function hidden_authors()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select user_id from user_settings where discoverable = false
  union
  select user_id from account_deletions
$$;

revoke all on function hidden_authors() from public, anon, authenticated;
grant execute on function hidden_authors() to anon, authenticated;
```

## 4. `supabase/migrations/20261213000100_paper_stats.sql`

**errors today:** `paper_events` 404 (so `/api/track` counts nothing), `follows.source_paper` 400, `rpc/paper_stats`, `paper_sources`, `paper_days`, `stats_since` 404.

**what it fixes:** The dashboard's numbers: shown → opened → read → followed, where readers came from, and the day chart. Until then the dashboard shows only the counts that already exist.

**safe to re-run:** yes: `if not exists`, `or replace`, policies dropped first.

```sql
-- How papers are read: shown → opened → read → followed, where readers came from, and the counts that already
-- existed (votes, comments, cites, read-laters, builds), for the author's dashboard.
--
--   paper_events   one row per thing that happened, written only by the site's server (app/api/track), never
--                  read directly by anyone. No IPs, user agents or reader ids: `session_key` is a hash of a random
--                  id that lives in one browser tab's sessionStorage together with the paper's id, so it can only
--                  say "this tab already counted this paper", not link papers or tabs to a person.
--   follows.source_paper  the paper a follow came from. Not readable through the API (column privileges); it only
--                  ever comes back counted, through paper_stats().
--   paper_stats(), paper_sources(), paper_days()   aggregates for papers the caller wrote. Nothing else.
--
-- No foreign key from paper_events to publications: unpublishing a paper must not delete its history.
-- Safe to re-run.

create table if not exists paper_events (
  id bigint generated always as identity primary key,
  paper_id uuid not null,
  kind text not null check (kind in ('shown', 'opened', 'read', 'download')),
  source text check (source in ('discover', 'profile', 'search', 'other', 'direct')),
  ref_domain text check (char_length(ref_domain) <= 253),        -- only for source = 'other': the domain, no path
  depth smallint check (depth between 0 and 100),                -- how far down the paper, for 'read' and 'opened'
  session_key text check (char_length(session_key) = 64),        -- sha-256 hex, dedupe only
  at timestamptz not null default now()
);
create index if not exists paper_events_by_paper on paper_events (paper_id, kind, at);
-- Each tab counts a paper once per kind (downloads are counted every time).
create unique index if not exists paper_events_once on paper_events (paper_id, kind, session_key)
  where session_key is not null and kind <> 'download';
alter table paper_events enable row level security;           -- no policies: only the server writes, nobody reads
revoke all on paper_events from anon, authenticated;

-- Where a follow came from. Follows stay public (who follows whom is shown on profiles); this column isn't.
alter table follows add column if not exists source_paper uuid;
revoke select on follows from anon, authenticated;
grant select (follower_id, followee_id, created_at) on follows to anon, authenticated;
-- A follow can only name a paper by the person being followed.
drop policy if exists "follows: from one of their papers" on follows;
create policy "follows: from one of their papers" on follows as restrictive for insert to authenticated
  with check (source_paper is null or exists (select 1 from publications p where p.id = source_paper and p.author_id = followee_id));

-- When tracking started (the dashboard says "since <date>"): the first event, or null before there is one.
create or replace function stats_since()
returns timestamptz
language sql stable security definer set search_path = public as $$
  select min(at) from paper_events
$$;
revoke all on function stats_since() from public, anon, authenticated;
grant execute on function stats_since() to authenticated;

-- Per paper, for every paper the caller has published, counted since `since` (null: all of it).
-- Tracked counts (shown, opened, read, depth, downloads, followed) only exist from when tracking started;
-- the rest (votes, comments, cites, read-laters, builds) count their whole history within the range.
create or replace function paper_stats(since timestamptz default null)
returns table (
  paper_id uuid, slug text, title text, published_at timestamptz,
  shown integer, opened integer, read integer, avg_depth numeric, followed integer,
  up integer, down integer, comments integer, cites integer, saves integer, builds integer, downloads integer
)
language sql stable security definer set search_path = public as $$
  with mine as (
    select id, slug, title, published_at from publications where author_id = auth.uid()
  ), ev as (
    select e.paper_id,
      count(*) filter (where kind = 'shown') as shown,
      count(*) filter (where kind = 'opened') as opened,
      count(*) filter (where kind = 'read') as read,
      avg(depth) filter (where kind = 'read' or kind = 'opened') as depth,
      count(*) filter (where kind = 'download') as downloads
    from paper_events e join mine m on m.id = e.paper_id
    where since is null or e.at >= since
    group by e.paper_id
  )
  select m.id, m.slug, m.title, m.published_at,
    coalesce(ev.shown, 0)::integer, coalesce(ev.opened, 0)::integer, coalesce(ev.read, 0)::integer,
    round(ev.depth, 1),
    (select count(*) from follows f where f.source_paper = m.id and (since is null or f.created_at >= since))::integer,
    (select count(*) from endorsements v where v.kind = 'paper' and v.target_id::uuid = m.id and v.value = 1 and (since is null or v.created_at >= since))::integer,
    (select count(*) from endorsements v where v.kind = 'paper' and v.target_id::uuid = m.id and v.value = -1 and (since is null or v.created_at >= since))::integer,
    (select count(*) from comments c where c.kind = 'paper' and c.target_id = m.id and (since is null or c.created_at >= since))::integer,
    (select count(*) from publications p where m.slug = any (p.cites) and p.id <> m.id and (since is null or p.published_at >= since))::integer,
    (select count(*) from saves s where s.kind = 'paper' and s.target_id = m.id and (since is null or s.created_at >= since))::integer,
    (select count(*) from ideas i where i.builds_on = m.id and (since is null or i.created_at >= since))::integer,
    coalesce(ev.downloads, 0)::integer
  from mine m left join ev on ev.paper_id = m.id
  order by m.published_at desc
$$;
revoke all on function paper_stats(timestamptz) from public, anon, authenticated;
grant execute on function paper_stats(timestamptz) to authenticated;

-- Where readers came from (opens), for one of the caller's papers, or all of them (paper null).
create or replace function paper_sources(paper uuid default null, since timestamptz default null)
returns table (source text, ref_domain text, opened integer)
language sql stable security definer set search_path = public as $$
  select coalesce(e.source, 'direct'), case when e.source = 'other' then e.ref_domain end, count(*)::integer
  from paper_events e
  join publications p on p.id = e.paper_id and p.author_id = auth.uid()
  where e.kind = 'opened' and (paper is null or e.paper_id = paper) and (since is null or e.at >= since)
  group by 1, 2
  order by 3 desc
  limit 50
$$;
revoke all on function paper_sources(uuid, timestamptz) from public, anon, authenticated;
grant execute on function paper_sources(uuid, timestamptz) to authenticated;

-- Day by day (UTC), for the chart: one of the caller's papers, or all of them (paper null).
create or replace function paper_days(paper uuid default null, since timestamptz default null)
returns table (day date, shown integer, opened integer, read integer, followed integer, up integer)
language sql stable security definer set search_path = public as $$
  with mine as (
    select id from publications where author_id = auth.uid() and (paper is null or id = paper)
  ), ev as (
    select (e.at at time zone 'utc')::date as day,
      count(*) filter (where kind = 'shown') as shown,
      count(*) filter (where kind = 'opened') as opened,
      count(*) filter (where kind = 'read') as read
    from paper_events e join mine m on m.id = e.paper_id
    where since is null or e.at >= since
    group by 1
  ), fo as (
    select (f.created_at at time zone 'utc')::date as day, count(*) as n
    from follows f join mine m on m.id = f.source_paper
    where since is null or f.created_at >= since
    group by 1
  ), vo as (
    select (v.created_at at time zone 'utc')::date as day, count(*) as n
    from endorsements v join mine m on m.id = v.target_id::uuid
    where v.kind = 'paper' and v.value = 1 and (since is null or v.created_at >= since)
    group by 1
  )
  select d.day,
    coalesce(ev.shown, 0)::integer, coalesce(ev.opened, 0)::integer, coalesce(ev.read, 0)::integer,
    coalesce(fo.n, 0)::integer, coalesce(vo.n, 0)::integer
  from (select day from ev union select day from fo union select day from vo) d
  left join ev on ev.day = d.day left join fo on fo.day = d.day left join vo on vo.day = d.day
  order by d.day
$$;
revoke all on function paper_days(uuid, timestamptz) from public, anon, authenticated;
grant execute on function paper_days(uuid, timestamptz) to authenticated;
```

## 5. `supabase/migrations/20261213000200_unpublish.sql`

**errors today:** `publications.unpublished_at` 400: one per fresh tab, on every page that lists papers (the site then remembers it's missing for 10 minutes).

**what it fixes:** `\settings` → "unpublish all my papers", and the restrictive policy that hides a paper taken down from everyone but its author. Removes the 400 from every tab.

**safe to re-run:** yes: `add column if not exists`, the policy is dropped first.

```sql
-- Unpublishing without deleting: a paper taken down keeps its row, its PDF and its history, and is hidden from
-- everyone but its author until it's published again (publishing it again clears the mark). Used by
-- \settings → "unpublish all my papers". Nothing here deletes anything.
-- Safe to re-run.

alter table publications add column if not exists unpublished_at timestamptz;

-- Hidden from everyone but the author (restrictive: ANDed with "papers: anyone can read").
drop policy if exists "papers: not while unpublished" on publications;
create policy "papers: not while unpublished" on publications as restrictive for select
  using (unpublished_at is null or author_id = auth.uid());

-- Discover's list of authors to leave out is unchanged; unpublished papers are simply not readable.
-- The dashboard still counts them for their author (paper_stats reads as the definer, by author_id).
```

## 6. `supabase/migrations/20261221000000_limits.sql`

**errors today:** nothing errors today: this is new, from the security audit (queue item 2).

**what it fixes:** Size limits on a paper's title (500), abstract (20,000), LaTeX (4M characters), slug shape and field, and on a draft's LaTeX and parts. Today one request can store a row of any size.

**safe to re-run:** yes: each constraint is dropped and added again. `NOT VALID`, so rows already stored are not checked and can't make it fail; new writes are.

```sql
-- Size limits on what people write into papers and drafts. Everything else people type already has one (ideas,
-- comments, names, bios, lists); a paper's title, abstract and LaTeX, and a draft, had none, so one request could
-- store a row of any size. The limits are far above any real paper (the longest LaTeX on arXiv is a few MB with its
-- figures; the text alone is rarely 1 MB).
--
-- NOT VALID: rows already stored aren't checked (nothing is rewritten, and an old outsized row can't stop this from
-- running); every insert, and every update of a row, is. Safe to run again: each limit is dropped and added again.

alter table publications drop constraint if exists publications_title_size;
alter table publications add constraint publications_title_size check (char_length(title) <= 500) not valid;
alter table publications drop constraint if exists publications_abstract_size;
alter table publications add constraint publications_abstract_size check (char_length(abstract) <= 20000) not valid;
alter table publications drop constraint if exists publications_source_size;
alter table publications add constraint publications_source_size check (char_length(source) <= 4000000) not valid;
alter table publications drop constraint if exists publications_slug_shape;
alter table publications add constraint publications_slug_shape check (slug ~ '^[a-z0-9-]{1,160}$') not valid;
alter table publications drop constraint if exists publications_field_size;
alter table publications add constraint publications_field_size check (char_length(field) <= 60) not valid;

alter table documents drop constraint if exists documents_source_size;
alter table documents add constraint documents_source_size check (char_length(source) <= 4000000) not valid;
alter table documents drop constraint if exists documents_parts_size;
alter table documents add constraint documents_parts_size check (
  octet_length(metadata::text) <= 1000000 and octet_length(design::text) <= 1000000 and octet_length(coalesce(graphs::text, '')) <= 4000000
) not valid;
```

## 7. `supabase/migrations/20261226000000_signed_names.sql`

**errors today:** nothing errors; it's a leak. The site has stopped signing with the email, but what was posted before still shows it.

**what it fixes:** Signs old ideas, margin notes and reports again with the writer's own name (or "Anonymous"), only where the name was the front half of their email. From then on the database writes the name itself, so nobody can sign as somebody else.

**safe to re-run:** yes. Papers aren't touched: if one was published under an email's front half, its author has to change it.

```sql
-- Names on ideas, margin notes and referee reports are written by the database, not by whoever sends the row.
--
-- Two things were wrong. The site signed them with the first half of the writer's email when their account had no full
-- name (the site no longer does), and the database took any name it was sent, so an idea could be signed as anyone.
-- Now the name is the one on the writer's profile, else the full name their sign-in came with, else "Anonymous"; and
-- it can't be changed afterwards.
--
-- The rows already signed with the front of an email are signed again with that name. Papers aren't touched: their
-- author line is typed by hand and printed in the PDF.
--
-- Safe to run again: functions are replaced, triggers dropped first, and a second pass finds nothing left to re-sign.

create or replace function public_name(uid uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select left(coalesce(
    (select nullif(btrim(p.display_name), '') from profiles p where p.id = uid),
    (select nullif(btrim(u.raw_user_meta_data->>'full_name'), '') from auth.users u where u.id = uid),
    'Anonymous'), 80)
$$;
revoke all on function public_name(uuid) from public, anon, authenticated;

create or replace function signed_by_author() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.author_name := case when tg_op = 'INSERT' then public_name(new.author_id) else old.author_name end;
  return new;
end $$;
create or replace function signed_by_referee() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.referee_name := case when tg_op = 'INSERT' then public_name(new.referee_id) else old.referee_name end;
  return new;
end $$;
revoke all on function signed_by_author() from public, anon, authenticated;
revoke all on function signed_by_referee() from public, anon, authenticated;

-- What's already there (before the triggers go on, and with the reports' own guard standing aside for it).
drop trigger if exists signed_by_author on ideas;
drop trigger if exists signed_by_author on margin_notes;
drop trigger if exists signed_by_referee on referee_reports;
update ideas x set author_name = public_name(x.author_id) from auth.users u
  where u.id = x.author_id and x.author_name = split_part(u.email, '@', 1) and x.author_name <> public_name(x.author_id);
update margin_notes x set author_name = public_name(x.author_id) from auth.users u
  where u.id = x.author_id and x.author_name = split_part(u.email, '@', 1) and x.author_name <> public_name(x.author_id);
alter table referee_reports disable trigger referee_reports_guard;
update referee_reports x set referee_name = public_name(x.referee_id) from auth.users u
  where u.id = x.referee_id and x.referee_name = split_part(u.email, '@', 1) and x.referee_name <> public_name(x.referee_id);
alter table referee_reports enable trigger referee_reports_guard;

create trigger signed_by_author before insert or update on ideas for each row execute function signed_by_author();
create trigger signed_by_author before insert or update on margin_notes for each row execute function signed_by_author();
create trigger signed_by_referee before insert or update on referee_reports for each row execute function signed_by_referee();
```

## 8. `supabase/migrations/20261226000100_blocks_everywhere.sql`

**errors today:** nothing errors.

**what it fixes:** Somebody you blocked can't file a referee report on your papers, change the one they have, or write in their margins. What they wrote before stays.

**safe to re-run:** yes. It needs 3 (`settings.sql`) to have run.

```sql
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
```

## 9. `supabase/migrations/20261226000200_editing_and_threads.sql`

**errors today:** `comments.edited_at` and `ideas.edited_at` 400, once per fresh tab.

**what it fixes:** Comments and ideas get an edit button (it stays hidden until this runs). A referee report can't be rewritten once you've answered it. Blocks and "nobody may build on my work" cover ideas built on ideas. Margin notes and referee reports can be reported as themselves (until then the paper is reported, with the note named in the reason). Nobody can publish a row that claims your draft.

**safe to re-run:** yes. It needs 3 (`settings.sql`) to have run.

```sql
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
```

## 10. `supabase/migrations/20261226000300_real_dates.sql`

**errors today:** nothing.

**what it fixes:** Papers, ideas, comments, margin notes and referee reports are dated when they arrive, and the date can't be changed afterwards. Today anyone who writes to the database by hand can pick any date.

**safe to re-run:** yes. It doesn't need the others.

```sql
-- The date on a paper, an idea, a comment, a margin note or a referee report is the day it was really posted.
--
-- The database took whatever date it was sent. The site never sends a wrong one, but a request made by hand could post
-- an idea dated 2099, which then sits at the top of "newest" for good, or a comment from before the paper existed.
-- Now a new row is dated when it arrives, and its date can't be changed afterwards.
--
-- Only for rows sent by a visitor or somebody signed in: you, in the SQL editor, can still set any date. Rows already
-- there aren't touched. Doesn't need any other migration. Safe to run again: the functions are replaced, and each
-- trigger is dropped and made again.

create or replace function dated_on_arrival() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.created_at := case when tg_op = 'INSERT' then now() else old.created_at end;
  end if;
  return new;
end $$;

create or replace function published_on_arrival() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.published_at := case when tg_op = 'INSERT' then now() else old.published_at end;
  end if;
  return new;
end $$;

drop trigger if exists dated_on_arrival on ideas;
create trigger dated_on_arrival before insert or update on ideas for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on comments;
create trigger dated_on_arrival before insert or update on comments for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on margin_notes;
create trigger dated_on_arrival before insert or update on margin_notes for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on referee_reports;
create trigger dated_on_arrival before insert or update on referee_reports for each row execute function dated_on_arrival();
drop trigger if exists published_on_arrival on publications;
create trigger published_on_arrival before insert or update on publications for each row execute function published_on_arrival();
```

## 11. `supabase/migrations/20261228000000_erase_accounts.sql`

**errors today:** nothing.

**what it fixes:** A deleted account is erased for good 14 days after it asked, as /privacy says. The database refuses to erase anyone who didn't ask, or whose time isn't up. Running it erases nothing; the site's daily timer does, once SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET are on Vercel.

**safe to re-run:** yes.

```sql
-- Erasing for good the accounts that asked to be deleted, 14 days after they asked. (Until then they're only hidden.)
-- The site's daily timer calls this (app/api/account/erase), then removes the files and the sign-in (lib/account/purge.ts).
--
-- The database holds the lock, not the site: whatever it's asked, it erases nobody who isn't in account_deletions, and
-- nobody whose 14 days aren't over. An account you stopped yourself is put there with requested_at = 'infinity', so its
-- time never comes.
--
-- Needs 20261211000400_delete_account.sql and 20261213000000_settings.sql. Running this erases nothing. Safe to run again.
create or replace function erase_account(uid uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from account_deletions where user_id = uid and requested_at <= now() - interval '14 days') then
    raise exception using errcode = 'P0001', message = 'That account isn''t due to be erased.';
  end if;
  delete from paper_events where paper_id in (select id from publications where author_id = uid);   -- (its papers' counts)
  perform delete_account(uid);
end $$;
revoke all on function erase_account(uuid) from public, anon, authenticated;
grant execute on function erase_account(uuid) to service_role;
```

## 12. `supabase/migrations/20261228000100_private_pdfs.sql`

**errors today:** nothing. **After the push, not before.**

**what it fixes:** PDFs, earlier versions and line maps open only while their paper does.

**safe to re-run:** yes.

```sql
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
```
