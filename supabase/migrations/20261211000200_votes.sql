-- One of each, enforced by the database, and the vote counts made by the database.
--   votes (endorsements)  one per person per post, +1 or -1; double clicks and races can't stack them
--   read later (saves)    one per person per post
--   follows               one per pair, never yourself
--   reports               one per person per item (the site treats a second as "already reported")
-- Any doubles already in the live tables are removed first (the oldest row is kept), or the unique index
-- couldn't be made. On a clean database there are none.

-- A unique index on exactly these columns, unless one (or the primary key) is already there.
create or replace function pg_temp.ensure_unique(t text, cols text[], name text) returns void language plpgsql as $$
begin
  if not exists (
    select 1 from pg_index i
    join pg_class c on c.oid = i.indrelid and c.relname = t
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    where i.indisunique and i.indpred is null
      and (select array_agg(a.attname::text order by a.attname) from pg_attribute a
           where a.attrelid = c.oid and a.attnum = any(i.indkey)) = (select array_agg(x order by x) from unnest(cols) x)
  ) then
    execute format('create unique index %I on public.%I (%s)', name, t,
      (select string_agg(format('%I', x), ', ') from unnest(cols) x));
  end if;
end $$;

-- Votes ----------------------------------------------------------------------------------------------------
alter table endorsements add column if not exists value smallint not null default 1;
update endorsements set value = 1 where value is null or value not in (-1, 1);
delete from endorsements a using endorsements b
  where a.user_id = b.user_id and a.kind = b.kind and a.target_id = b.target_id and a.ctid > b.ctid;
select pg_temp.ensure_unique('endorsements', array['user_id', 'kind', 'target_id'], 'endorsements_one_per_person');
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.endorsements'::regclass and conname = 'endorsements_value_is_up_or_down') then
    alter table endorsements add constraint endorsements_value_is_up_or_down check (value in (-1, 1));
  end if;
end $$;
create index if not exists endorsements_by_target on endorsements (target_id);

-- Read later -----------------------------------------------------------------------------------------------
delete from saves a using saves b
  where a.user_id = b.user_id and a.kind = b.kind and a.target_id = b.target_id and a.ctid > b.ctid;
select pg_temp.ensure_unique('saves', array['user_id', 'kind', 'target_id'], 'saves_one_per_person');

-- Follows --------------------------------------------------------------------------------------------------
delete from follows where follower_id = followee_id;
delete from follows a using follows b
  where a.follower_id = b.follower_id and a.followee_id = b.followee_id and a.ctid > b.ctid;
select pg_temp.ensure_unique('follows', array['follower_id', 'followee_id'], 'follows_one_per_pair');
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.follows'::regclass and contype = 'c'
                 and pg_get_constraintdef(oid) ilike '%follower_id <> followee_id%') then
    alter table follows add constraint follows_not_yourself check (follower_id <> followee_id);
  end if;
end $$;

-- Reports (the reporter column's name is found, not assumed: see …_core_rls.sql) ----------------------------
do $$
declare o text := coalesce(
  (select column_name::text from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and data_type = 'uuid' and column_default ilike '%auth.uid()%'
    order by ordinal_position limit 1), 'reporter_id');
begin
  execute format('delete from reports a using reports b where a.%1$I = b.%1$I and a.kind = b.kind and a.target_id = b.target_id and a.ctid > b.ctid', o);
  perform pg_temp.ensure_unique('reports', array[o, 'kind', 'target_id'], 'reports_one_per_person');
end $$;

-- The counts -----------------------------------------------------------------------------------------------
-- Ups and downs for up to 500 posts, totalled in the database. Votes themselves are private rows (see
-- …_core_rls.sql), so this runs as the table's owner and hands back totals only, never who voted.
create or replace function post_votes(ids uuid[])
returns table (kind text, target_id uuid, up integer, down integer)
language sql stable security definer set search_path = public as $$
  select e.kind::text, e.target_id::uuid,
         (count(*) filter (where e.value = 1))::integer,
         (count(*) filter (where e.value = -1))::integer
  from endorsements e
  where e.target_id::uuid = any (ids[1:500])
  group by e.kind, e.target_id
$$;
revoke all on function post_votes(uuid[]) from public, anon, authenticated;
grant execute on function post_votes(uuid[]) to anon, authenticated;

-- Upvotes on your own posts, for your notifications: when, and on what, but not by whom.
create or replace function my_upvotes()
returns table (target_id uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.target_id::uuid, e.created_at
  from endorsements e
  where e.value = 1 and e.user_id <> auth.uid()
    and ((e.kind = 'paper' and exists (select 1 from publications p where p.id = e.target_id::uuid and p.author_id = auth.uid()))
      or (e.kind = 'idea' and exists (select 1 from ideas i where i.id = e.target_id::uuid and i.author_id = auth.uid())))
  order by e.created_at desc
  limit 1000
$$;
revoke all on function my_upvotes() from public, anon, authenticated;
grant execute on function my_upvotes() to authenticated;
