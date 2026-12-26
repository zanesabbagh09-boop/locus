# The database

Every table, policy, function and storage bucket locus uses is in `migrations/`, oldest first. The database can be rebuilt from them alone.

| migration | what it is |
| --- | --- |
| `20261201000000_core_tables.sql` | profiles, drafts, papers, ideas, follows, comments, votes, reports (first made by hand in the dashboard; written down here) |
| `20261202000000_rooms.sql` | problems, margin notes, writing sessions, read later, paper numbers |
| `20261203000000_academy.sql` | journals, referee reports, credence, paper versions, citations |
| `20261204000000_lists.sql` | reading lists (the page is gone; the tables stay), seminars |
| `20261205000000_gazette.sql` | the gazette's mailing list |
| `20261206000000_photos.sql` | photos on papers |
| `20261207000000_field_colors.sql` | each person's field colors |
| `20261211000000_core_rls.sql` | row-level security on the core tables |
| `20261211000100_storage.sql` | the four storage buckets and who may touch which files |
| `20261211000200_votes.sql` | one vote / bookmark / follow / report per person, and vote totals counted in the database |
| `20261211000300_rate_limits.sql` | rate limits on publishing, comments, ideas, votes, reports, follows, bookmarks, margin notes |
| `20261211000400_delete_account.sql` | `delete_account(uid)`: the real erasing of an account (now only the purge job's; see `lib/account/purge.ts`) |
| `20261211000500_paper_origin.sql` | where an imported paper came from, and its license |
| `20261211000600_draft_print.sql` | what a draft was when last published, for "unpublished changes" |
| `20261211000700_page_reads.sql` | indexes for the pages the server reads (fields, profiles, family trees) |
| `20261213000000_settings.sql` | settings, muted words and accounts, blocks (checked on comments, votes, follows, build-ons), usernames, a license on papers, soft account deletion |
| `20261213000100_paper_stats.sql` | the dashboard: paper events written by the server, where a follow came from, aggregates for authors |
| `20261213000200_unpublish.sql` | unpublishing without deleting (`unpublished_at`) |

## Checking it without a Supabase project

```sh
npm run test:db
```

This builds a Postgres in memory (PGlite), loads `tests/supabase-stubs.sql` (Supabase's roles, `auth.uid()`, storage), and runs every migration, twice over. It then checks the rules with two fake people and a signed-out visitor. It also replays the migrations onto tables shaped like the hand-made live ones. CI runs it on every push.

## A local Supabase

With Docker running:

```sh
npx supabase init      # once: writes supabase/config.toml, keeps migrations/
npx supabase start     # a local Supabase, with every migration applied
npx supabase db reset  # start again from the migrations
```

## The live database

The first seven migrations (through `…_field_colors.sql`) were already run by hand in the SQL editor. Before anything else, mark them as applied, so they aren't run twice. They are safe to re-run, but there's no need.

```sh
npx supabase link --project-ref <ref>
npx supabase migration repair --status applied 20261201000000 20261202000000 20261203000000 20261204000000 20261205000000 20261206000000 20261207000000
npx supabase db push --dry-run   # shows the four new ones
npx supabase db push
```

Before pushing `…_core_rls.sql`, save the policies that are there now. That migration replaces every policy on the eight core tables:

```sql
select tablename, policyname, cmd, roles, qual, with_check from pg_policies
where schemaname in ('public', 'storage') order by tablename, policyname;
```

Deploy the site's code first, then push. The code works with or without the new migrations: until `post_votes` exists it counts votes the old way.
