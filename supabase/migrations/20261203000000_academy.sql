-- locus, part two: journals, referee reports, credence on open problems, paper versions, and citations
-- between papers. Paste the whole file into Supabase's SQL editor and run it. Safe to run more than once.
-- Run supabase/migrations/20261202000000_rooms.sql first (credence hangs off its problems table).
-- Each table ends with its GRANT lines: the site can't see a new table until it has been granted.

-- 1. Journals ---------------------------------------------------------------------------------
create table if not exists journals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name text not null check (char_length(name) between 3 and 80),
  about text not null default '' check (char_length(about) <= 600),
  field text not null default 'Other',
  editor_id uuid not null default auth.uid() references auth.users on delete cascade,
  editor_name text not null check (char_length(editor_name) between 1 and 80),
  current_issue int not null default 1 check (current_issue between 1 and 9999),
  created_at timestamptz not null default now()
);
alter table journals enable row level security;
drop policy if exists "journals: anyone can read" on journals;
create policy "journals: anyone can read" on journals for select using (true);
drop policy if exists "journals: found your own, three at most" on journals;
create policy "journals: found your own, three at most" on journals for insert
  with check (auth.uid() = editor_id and (select count(*) from journals j where j.editor_id = auth.uid()) < 3);
drop policy if exists "journals: edit your own" on journals;
create policy "journals: edit your own" on journals for update using (auth.uid() = editor_id) with check (auth.uid() = editor_id);
drop policy if exists "journals: close your own" on journals;
create policy "journals: close your own" on journals for delete using (auth.uid() = editor_id);
grant select on journals to anon, authenticated;
grant insert, update, delete on journals to authenticated;

-- A paper sent to a journal: submitted by its author, then accepted into an issue (or declined) by the editor.
create table if not exists journal_papers (
  journal_id uuid not null references journals (id) on delete cascade,
  publication_id uuid not null references publications (id) on delete cascade,
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'declined')),
  issue int check (issue between 1 and 9999),
  submitted_by uuid not null default auth.uid() references auth.users on delete cascade,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (journal_id, publication_id)
);
create index if not exists journal_papers_by_paper on journal_papers (publication_id);
alter table journal_papers enable row level security;
drop policy if exists "journal papers: accepted ones are public; yours and your journal's too" on journal_papers;
create policy "journal papers: accepted ones are public; yours and your journal's too" on journal_papers for select
  using (status = 'accepted' or submitted_by = auth.uid() or exists (select 1 from journals j where j.id = journal_id and j.editor_id = auth.uid()));
drop policy if exists "journal papers: submit your own paper" on journal_papers;
create policy "journal papers: submit your own paper" on journal_papers for insert
  with check (submitted_by = auth.uid() and status = 'submitted' and issue is null
    and exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
drop policy if exists "journal papers: the editor decides" on journal_papers;
create policy "journal papers: the editor decides" on journal_papers for update
  using (exists (select 1 from journals j where j.id = journal_id and j.editor_id = auth.uid()))
  with check (exists (select 1 from journals j where j.id = journal_id and j.editor_id = auth.uid()));
drop policy if exists "journal papers: the author or the editor takes it out" on journal_papers;
create policy "journal papers: the author or the editor takes it out" on journal_papers for delete
  using (submitted_by = auth.uid() or exists (select 1 from journals j where j.id = journal_id and j.editor_id = auth.uid()));
grant select on journal_papers to anon, authenticated;
grant insert, update, delete on journal_papers to authenticated;

-- 2. Referee reports --------------------------------------------------------------------------
create table if not exists referee_reports (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications (id) on delete cascade,
  referee_id uuid not null default auth.uid() references auth.users on delete cascade,
  referee_name text not null check (char_length(referee_name) between 1 and 80),
  verdict text not null check (verdict in ('accept', 'minor', 'major', 'reject')),
  summary text not null check (char_length(summary) between 20 and 1500),
  concerns text not null default '' check (char_length(concerns) <= 3000),
  reply text check (char_length(reply) <= 2000),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (publication_id, referee_id)
);
alter table referee_reports enable row level security;
drop policy if exists "reports: anyone can read" on referee_reports;
create policy "reports: anyone can read" on referee_reports for select using (true);
drop policy if exists "reports: referee a paper that isn't yours" on referee_reports;
create policy "reports: referee a paper that isn't yours" on referee_reports for insert
  with check (auth.uid() = referee_id and not exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
drop policy if exists "reports: the referee, or the paper's author (to reply)" on referee_reports;
create policy "reports: the referee, or the paper's author (to reply)" on referee_reports for update
  using (auth.uid() = referee_id or exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
drop policy if exists "reports: withdraw your own" on referee_reports;
create policy "reports: withdraw your own" on referee_reports for delete using (auth.uid() = referee_id);
grant select on referee_reports to anon, authenticated;
grant insert, update, delete on referee_reports to authenticated;
-- Who may change what: the author can only write the reply; the referee can't touch the reply.
create or replace function referee_reports_guard() returns trigger language plpgsql as $$
begin
  new.id := old.id;
  new.publication_id := old.publication_id;
  new.referee_id := old.referee_id;
  new.created_at := old.created_at;
  if auth.uid() is distinct from old.referee_id then
    new.referee_name := old.referee_name;
    new.verdict := old.verdict;
    new.summary := old.summary;
    new.concerns := old.concerns;
    new.replied_at := now();
  else
    new.reply := old.reply;
    new.replied_at := old.replied_at;
  end if;
  return new;
end $$;
drop trigger if exists referee_reports_guard on referee_reports;
create trigger referee_reports_guard before update on referee_reports for each row execute function referee_reports_guard();

-- 3. Credence: how likely each person thinks an open problem is true -----------------------------
create table if not exists problem_credences (
  problem_no bigint not null references problems (no) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  credence smallint not null check (credence between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (problem_no, user_id)
);
alter table problem_credences enable row level security;
drop policy if exists "credences: anyone can read" on problem_credences;
create policy "credences: anyone can read" on problem_credences for select using (true);
drop policy if exists "credences: say yours, while it's open" on problem_credences;
create policy "credences: say yours, while it's open" on problem_credences for insert
  with check (auth.uid() = user_id and exists (select 1 from problems p where p.no = problem_no and p.status = 'open'));
drop policy if exists "credences: change yours, while it's open" on problem_credences;
create policy "credences: change yours, while it's open" on problem_credences for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from problems p where p.no = problem_no and p.status = 'open'));
drop policy if exists "credences: take yours back" on problem_credences;
create policy "credences: take yours back" on problem_credences for delete using (auth.uid() = user_id);
grant select on problem_credences to anon, authenticated;
grant insert, update, delete on problem_credences to authenticated;

-- 4. Versions of a paper: each published state, kept ---------------------------------------------
create table if not exists publication_versions (
  publication_id uuid not null references publications (id) on delete cascade,
  version int not null check (version between 1 and 999),
  author_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  note text not null default '' check (char_length(note) <= 300),
  pdf_path text not null,
  source text not null,
  created_at timestamptz not null default now(),
  primary key (publication_id, version)
);
alter table publication_versions enable row level security;
drop policy if exists "versions: anyone can read" on publication_versions;
create policy "versions: anyone can read" on publication_versions for select using (true);
drop policy if exists "versions: of your own paper" on publication_versions;
create policy "versions: of your own paper" on publication_versions for insert
  with check (auth.uid() = author_id and exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
grant select on publication_versions to anon, authenticated;
grant insert on publication_versions to authenticated;

-- 5. Citations between papers: the locus papers each paper links to (filled in when it's published) ---
alter table publications add column if not exists cites text[] not null default '{}';
create index if not exists publications_cites on publications using gin (cites);
