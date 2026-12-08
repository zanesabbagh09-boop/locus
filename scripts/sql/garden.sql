-- locus, part three: reading lists and seminars.
-- Paste the whole file into Supabase's SQL editor and run it. Safe to run more than once.
-- (Everything else added with it — the tour, constellations, paths, the gazette, family trees, field pages,
-- live sparks on the map — needs no SQL.)
-- Each table ends with its GRANT lines: the site can't see a new table until it has been granted.

-- 1. Reading lists ----------------------------------------------------------------------------
-- A list is a syllabus: papers in the order they should be read. Anyone signed in can keep up to twenty.
create table if not exists reading_lists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,70}$'),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  owner_name text not null check (char_length(owner_name) between 1 and 80),
  title text not null check (char_length(title) between 3 and 90),
  about text not null default '' check (char_length(about) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reading_lists_owner on reading_lists (owner_id);
alter table reading_lists enable row level security;
drop policy if exists "reading lists: anyone can read" on reading_lists;
create policy "reading lists: anyone can read" on reading_lists for select using (true);
drop policy if exists "reading lists: start your own, twenty at most" on reading_lists;
create policy "reading lists: start your own, twenty at most" on reading_lists for insert
  with check (auth.uid() = owner_id and (select count(*) from reading_lists mine where mine.owner_id = auth.uid()) < 20);
drop policy if exists "reading lists: edit your own" on reading_lists;
create policy "reading lists: edit your own" on reading_lists for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "reading lists: take down your own" on reading_lists;
create policy "reading lists: take down your own" on reading_lists for delete using (auth.uid() = owner_id);
grant select on reading_lists to anon, authenticated;
grant insert, update, delete on reading_lists to authenticated;

-- The papers on a list, in order, each with a line on why it's there. Sixty to a list at most.
create table if not exists reading_list_items (
  list_id uuid not null references reading_lists (id) on delete cascade,
  publication_id uuid not null references publications (id) on delete cascade,
  position int not null default 0 check (position between 0 and 999),
  note text not null default '' check (char_length(note) <= 280),
  added_at timestamptz not null default now(),
  primary key (list_id, publication_id)
);
create index if not exists reading_list_items_paper on reading_list_items (publication_id);
alter table reading_list_items enable row level security;
drop policy if exists "list items: anyone can read" on reading_list_items;
create policy "list items: anyone can read" on reading_list_items for select using (true);
drop policy if exists "list items: add to your own list, sixty at most" on reading_list_items;
create policy "list items: add to your own list, sixty at most" on reading_list_items for insert
  with check (
    exists (select 1 from reading_lists l where l.id = list_id and l.owner_id = auth.uid())
    and (select count(*) from reading_list_items already where already.list_id = reading_list_items.list_id) < 60
  );
drop policy if exists "list items: change your own list" on reading_list_items;
create policy "list items: change your own list" on reading_list_items for update
  using (exists (select 1 from reading_lists l where l.id = list_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from reading_lists l where l.id = list_id and l.owner_id = auth.uid()));
drop policy if exists "list items: take off your own list" on reading_list_items;
create policy "list items: take off your own list" on reading_list_items for delete
  using (exists (select 1 from reading_lists l where l.id = list_id and l.owner_id = auth.uid()));
grant select on reading_list_items to anon, authenticated;
grant insert, update, delete on reading_list_items to authenticated;

-- 2. Seminars ---------------------------------------------------------------------------------
-- A talk on a paper at a set time. Anyone signed in can hold one, on anyone's paper (a journal club),
-- with six announced at a time at most. The room itself is live only: nothing said in it is stored.
create table if not exists seminars (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications (id) on delete cascade,
  host_id uuid not null default auth.uid() references auth.users on delete cascade,
  host_name text not null check (char_length(host_name) between 1 and 80),
  title text not null default '' check (char_length(title) <= 120),
  starts_at timestamptz not null,
  minutes int not null default 45 check (minutes between 5 and 240),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists seminars_when on seminars (starts_at);
create index if not exists seminars_paper on seminars (publication_id);
alter table seminars enable row level security;
drop policy if exists "seminars: anyone can read" on seminars;
create policy "seminars: anyone can read" on seminars for select using (true);
drop policy if exists "seminars: announce your own, six at a time" on seminars;
create policy "seminars: announce your own, six at a time" on seminars for insert
  with check (
    auth.uid() = host_id
    and (select count(*) from seminars mine where mine.host_id = auth.uid() and mine.ended_at is null and mine.starts_at > now() - interval '1 day') < 6
  );
drop policy if exists "seminars: end or change your own" on seminars;
create policy "seminars: end or change your own" on seminars for update using (auth.uid() = host_id) with check (auth.uid() = host_id);
drop policy if exists "seminars: call off your own" on seminars;
create policy "seminars: call off your own" on seminars for delete using (auth.uid() = host_id);
grant select on seminars to anon, authenticated;
grant insert, update, delete on seminars to authenticated;
