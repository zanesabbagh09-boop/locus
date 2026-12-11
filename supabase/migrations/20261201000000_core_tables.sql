-- locus, the core: the tables everything else hangs off. They were first made by hand in Supabase's dashboard,
-- so until now the repo couldn't rebuild them. This file writes them down as the code uses them.
--
-- Against the live database it changes nothing: every statement is "if not exists", so tables and columns that
-- are already there are left exactly as they are (their types, defaults and constraints included). Against an
-- empty database (a new project, a local `supabase start`, the CI check) it builds them from scratch.
-- Row-level security and its policies come in a later migration (…_core_rls.sql), so that one file says who may
-- touch what, for every core table, in one place.
--
-- Where the code doesn't show a column's exact type, the choice here is marked "(inferred)".

-- Profiles: one per person, made the first time they set a name, a picture or a detail. ---------------------
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text,
  bio text check (char_length(bio) <= 280),
  updated_at timestamptz not null default now()
);
alter table profiles add column if not exists affiliation text;
alter table profiles add column if not exists location text;
alter table profiles add column if not exists website text;
alter table profiles add column if not exists orcid text;

-- Drafts: private to their owner, synced from the editor when signed in. -----------------------------------
create table if not exists documents (
  id uuid primary key,                                     -- made in the browser (crypto.randomUUID)
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null default '',
  metadata jsonb not null default '{}'::jsonb,             -- title, author, abstract, field, references
  design jsonb not null default '{}'::jsonb,
  graphs jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_by_owner on documents (owner_id, updated_at desc);

-- Published papers: a public, frozen copy of a draft. Unpublishing deletes the row. ----------------------------
create table if not exists publications (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 200),
  document_id uuid,                                        -- the draft it came from (no foreign key: drafts can go)
  slug text not null unique,
  title text not null,
  abstract text not null default '',
  field text not null default 'Other',
  source text not null default '',
  design jsonb,
  sections jsonb not null default '[]'::jsonb,             -- (inferred: an array of headings)
  excerpt text,
  featured_graph jsonb,
  fragments jsonb,                                         -- theorem cards (lib/publications/fragments.ts)
  pdf_path text not null,
  cover_path text,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table publications add column if not exists fragments jsonb;
create index if not exists publications_by_date on publications (published_at desc);
create index if not exists publications_by_author on publications (author_id);
create index if not exists publications_by_document on publications (document_id);

-- Ideas: short posts on Discover, optionally building on a paper. -------------------------------------------
create table if not exists ideas (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 200),
  field text not null default 'Other',
  body text not null check (char_length(body) between 1 and 1000),   -- (lib/ideas: MAX_IDEA must match)
  builds_on uuid references publications (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ideas_by_date on ideas (created_at desc);
create index if not exists ideas_by_paper on ideas (builds_on);

-- Follows: who reads whom. One row per pair; nobody follows themselves. --------------------------------------
create table if not exists follows (
  follower_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_by_followee on follows (followee_id);

-- Comments: on a paper or an idea (kind + target_id, so no foreign key), replies one level deep. --------------
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('paper', 'idea')),
  target_id uuid not null,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reply_to uuid references comments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),  -- (lib/social/comments: MAX_COMMENT)
  created_at timestamptz not null default now()
);
create index if not exists comments_by_target on comments (target_id);
create index if not exists comments_by_reply on comments (reply_to);

-- Votes (the code and the API still call them endorsements): +1 up, -1 down, one per person per post. --------
create table if not exists endorsements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('paper', 'idea')),
  target_id uuid not null,
  value smallint not null default 1 check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);
create index if not exists endorsements_by_target on endorsements (target_id);

-- Reports: something someone thinks breaks the rules. Only the site's moderators read them. -------------------
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('publication', 'idea', 'comment')),
  target_id uuid not null,
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  unique (reporter_id, kind, target_id)
);
