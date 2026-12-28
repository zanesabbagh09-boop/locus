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
