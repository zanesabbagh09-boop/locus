-- locus: the tables behind \problems, the margins of papers, the scriptorium's sittings, saved posts,
-- and permanent paper numbers. Paste the whole file into Supabase's SQL editor and run it.
-- Safe to run more than once. Until it has been run, those features stay switched off and nothing breaks.
-- Each table ends with its GRANT lines: Supabase no longer shows a new table to the site (the Data API)
-- until it has been granted to the API's roles. The policies then decide which rows each person can touch.

-- 1. Open problems (\problems) ------------------------------------------------------------
create table if not exists problems (
  no bigint generated always as identity primary key,
  idea_id uuid not null unique references ideas (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'open' check (status in ('open', 'proved', 'refuted')),
  solved_by uuid references publications (id) on delete set null,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table problems enable row level security;
drop policy if exists "problems: anyone can read" on problems;
create policy "problems: anyone can read" on problems for select using (true);
drop policy if exists "problems: pose your own idea" on problems;
create policy "problems: pose your own idea" on problems for insert
  with check (auth.uid() = author_id and exists (select 1 from ideas i where i.id = idea_id and i.author_id = auth.uid()));
drop policy if exists "problems: settle your own" on problems;
create policy "problems: settle your own" on problems for update using (auth.uid() = author_id) with check (auth.uid() = author_id);
drop policy if exists "problems: withdraw your own" on problems;
create policy "problems: withdraw your own" on problems for delete using (auth.uid() = author_id);
grant select on problems to anon, authenticated;
grant insert, update, delete on problems to authenticated;

-- 2. Notes in the margins of papers ---------------------------------------------------------
create table if not exists margin_notes (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 80),
  page int not null check (page between 1 and 2000),
  y real not null check (y >= 0 and y <= 1),
  body text not null check (char_length(body) between 1 and 140),
  created_at timestamptz not null default now()
);
create index if not exists margin_notes_by_paper on margin_notes (publication_id);
alter table margin_notes enable row level security;
drop policy if exists "margin notes: anyone can read" on margin_notes;
create policy "margin notes: anyone can read" on margin_notes for select using (true);
drop policy if exists "margin notes: write your own" on margin_notes;
create policy "margin notes: write your own" on margin_notes for insert with check (auth.uid() = author_id);
drop policy if exists "margin notes: erase your own, or any on your paper" on margin_notes;
create policy "margin notes: erase your own, or any on your paper" on margin_notes for delete
  using (auth.uid() = author_id or exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
grant select on margin_notes to anon, authenticated;
grant insert, delete on margin_notes to authenticated;

-- 3. Sittings in the scriptorium ----------------------------------------------------------
create table if not exists writing_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  minutes int not null check (minutes between 1 and 600),
  words int not null default 0 check (words between 0 and 100000),
  ended_at timestamptz not null default now()
);
create index if not exists writing_sessions_by_user on writing_sessions (user_id, ended_at);
alter table writing_sessions enable row level security;
drop policy if exists "sessions: anyone can read" on writing_sessions;
create policy "sessions: anyone can read" on writing_sessions for select using (true);
drop policy if exists "sessions: record your own" on writing_sessions;
create policy "sessions: record your own" on writing_sessions for insert with check (auth.uid() = user_id);
drop policy if exists "sessions: remove your own" on writing_sessions;
create policy "sessions: remove your own" on writing_sessions for delete using (auth.uid() = user_id);
grant select on writing_sessions to anon, authenticated;
grant insert, delete on writing_sessions to authenticated;

-- 4. Saved posts (the ribbon under a post; from before, in case it hasn't been run) ----------
create table if not exists saves (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('paper', 'idea')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);
alter table saves enable row level security;
drop policy if exists "saves: read your own" on saves;
create policy "saves: read your own" on saves for select using (auth.uid() = user_id);
drop policy if exists "saves: add your own" on saves;
create policy "saves: add your own" on saves for insert with check (auth.uid() = user_id);
drop policy if exists "saves: remove your own" on saves;
create policy "saves: remove your own" on saves for delete using (auth.uid() = user_id);
grant select, insert, delete on saves to authenticated;

-- 5. Permanent paper numbers ("locus, no. 12") -----------------------------------------------
-- Papers are numbered in the order they were first published. A number never changes and is never reused.
alter table publications add column if not exists serial_no bigint;
create sequence if not exists publications_serial_no_seq;
with ordered as (
  select id, row_number() over (order by published_at, id) as n from publications where serial_no is null
)
update publications p
set serial_no = (select coalesce(max(serial_no), 0) from publications) + ordered.n
from ordered
where p.id = ordered.id;
select setval(
  'publications_serial_no_seq',
  greatest(coalesce((select max(serial_no) from publications), 0), 1),
  exists (select 1 from publications where serial_no is not null)
);
create unique index if not exists publications_serial_no_key on publications (serial_no);
create or replace function publications_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.serial_no := old.serial_no; -- a number is permanent
  elsif not exists (select 1 from publications where id = new.id) then
    new.serial_no := nextval('publications_serial_no_seq'); -- a new paper: the next number
  end if;
  return new;
end $$;
drop trigger if exists publications_number on publications;
create trigger publications_number before insert or update on publications
  for each row execute function publications_number();
