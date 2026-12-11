-- Deleting an account: everything of theirs, in one transaction, published papers included (the privacy page and
-- the settings page say the same; keep the three in step). Called only by the site's server (the service role),
-- from app/api/account/delete, which then removes their files from storage and the sign-in itself.
--
-- Rows are deleted explicitly rather than left to foreign keys: comments, votes and bookmarks point at a post by
-- kind + id (no foreign key can), and the live tables were made by hand, so their cascades aren't certain.

create or replace function delete_account(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  papers uuid[];
  posts uuid[];
  reporter text;
  owner text;
begin
  if uid is null then raise exception 'no account given'; end if;
  select coalesce(array_agg(id), '{}') into papers from publications where author_id = uid;
  select papers || coalesce(array_agg(id), '{}') into posts from ideas where author_id = uid;

  -- What others left on their papers and ideas goes with them (it hangs off posts that won't exist).
  delete from comments where target_id::uuid = any (posts);
  delete from endorsements where target_id::uuid = any (posts);
  delete from saves where target_id::uuid = any (posts);
  -- Other people's ideas that built on their papers stay, no longer pointing at them.
  update ideas set builds_on = null where builds_on = any (papers) and author_id <> uid;

  -- Their own activity.
  delete from comments where author_id = uid;
  delete from endorsements where user_id = uid;
  delete from saves where user_id = uid;
  delete from follows where follower_id = uid or followee_id = uid;
  select coalesce((select column_name::text from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and data_type = 'uuid' and column_default ilike '%auth.uid()%'
    order by ordinal_position limit 1), 'reporter_id') into reporter;
  execute format('delete from reports where %I = $1', reporter) using uid;
  delete from problem_credences where user_id = uid;
  delete from problems where author_id = uid;
  delete from margin_notes where author_id = uid;
  delete from writing_sessions where user_id = uid;
  delete from referee_reports where referee_id = uid;
  delete from journal_papers where submitted_by = uid;
  delete from journals where editor_id = uid;
  delete from reading_lists where owner_id = uid;
  delete from seminars where host_id = uid;
  delete from gazette_subscribers where user_id = uid;
  delete from rate_events where user_id = uid;

  -- Their work: ideas, papers (with everything that hangs off a paper by foreign key: versions, margin notes,
  -- referee reports, journal entries, list entries, seminars), drafts, and the profile.
  delete from ideas where author_id = uid;
  delete from publication_versions where publication_id = any (papers) or author_id = uid;
  delete from publications where author_id = uid;
  select coalesce((select column_name::text from information_schema.columns
    where table_schema = 'public' and table_name = 'documents' and data_type = 'uuid' and column_default ilike '%auth.uid()%'
    order by ordinal_position limit 1), 'owner_id') into owner;
  execute format('delete from documents where %I = $1', owner) using uid;
  delete from profiles where id = uid;
end $$;
revoke all on function delete_account(uuid) from public, anon, authenticated;
grant execute on function delete_account(uuid) to service_role;
