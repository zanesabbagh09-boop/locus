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
