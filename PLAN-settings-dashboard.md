# settings + dashboard: plan

status: the code is built and in main (settings-dashboard branch: `4cb022b` settings, `c6014f1` counting reads, `b9b580b` the dashboard). the three migrations below are written and **not applied**. until they are, every page degrades: settings keep to this browser, the dashboard says it has nothing to count yet, unpublish is hidden.

## migrations, in order (you apply them)

1. `supabase/migrations/20261213000000_settings.sql`
   - `user_settings`: one row per account (default author, design, field, license, editor font size and wrap, notification and privacy choices).
     rls: read, insert and update your own row only (`user_id = auth.uid()`); update granted column by column.
   - `public_prefs(ids uuid[])`: security definer, returns only the public choices (show upvotes, show calendar) for profiles. granted to anon and authenticated.
   - `mutes`, `blocks`: yours alone. rls: read, add and remove your own (`owner_id = auth.uid()`). blocks also stop the blocked person commenting, voting, following and building on your papers (restrictive policies on those tables).
2. `supabase/migrations/20261213000100_paper_stats.sql`
   - `paper_events`: shown / opened / read / followed, written only by the server (no policies: nobody reads rows directly). no reader ids are stored.
   - `follows.source_paper`: which paper a follow came from (restrictive insert: only a paper by the person followed).
   - `stats_since()`, `paper_stats()`, `paper_sources()`, `paper_days()`: security definer, each returns counts for the caller's own papers only (`author_id = auth.uid()` inside). granted to authenticated.
3. `supabase/migrations/20261213000200_unpublish.sql`
   - `publications.unpublished_at`; a restrictive select policy hides unpublished papers from everyone but their author.

## before applying
- read each file in full; each is idempotent (`if not exists`, `drop policy if exists`).
- 2 depends on nothing in 1; 3 depends on nothing either. apply in order anyway, then reload the PostgREST schema cache.

## after applying
- settings sync across devices; the dashboard starts counting from that moment (no history before it); \unpublish appears in the library.
- `npm run test:db` covers the policies (138 checks on the settings-dashboard branch).
