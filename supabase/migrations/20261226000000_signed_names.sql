-- Names on ideas, margin notes and referee reports are written by the database, not by whoever sends the row.
--
-- Two things were wrong. The site signed them with the first half of the writer's email when their account had no full
-- name (the site no longer does), and the database took any name it was sent, so an idea could be signed as anyone.
-- Now the name is the one on the writer's profile, else the full name their sign-in came with, else "Anonymous"; and
-- it can't be changed afterwards.
--
-- The rows already signed with the front of an email are signed again with that name. Papers aren't touched: their
-- author line is typed by hand and printed in the PDF.
--
-- Safe to run again: functions are replaced, triggers dropped first, and a second pass finds nothing left to re-sign.

create or replace function public_name(uid uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select left(coalesce(
    (select nullif(btrim(p.display_name), '') from profiles p where p.id = uid),
    (select nullif(btrim(u.raw_user_meta_data->>'full_name'), '') from auth.users u where u.id = uid),
    'Anonymous'), 80)
$$;
revoke all on function public_name(uuid) from public, anon, authenticated;

create or replace function signed_by_author() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.author_name := case when tg_op = 'INSERT' then public_name(new.author_id) else old.author_name end;
  return new;
end $$;
create or replace function signed_by_referee() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.referee_name := case when tg_op = 'INSERT' then public_name(new.referee_id) else old.referee_name end;
  return new;
end $$;
revoke all on function signed_by_author() from public, anon, authenticated;
revoke all on function signed_by_referee() from public, anon, authenticated;

-- What's already there (before the triggers go on, and with the reports' own guard standing aside for it).
drop trigger if exists signed_by_author on ideas;
drop trigger if exists signed_by_author on margin_notes;
drop trigger if exists signed_by_referee on referee_reports;
update ideas x set author_name = public_name(x.author_id) from auth.users u
  where u.id = x.author_id and x.author_name = split_part(u.email, '@', 1) and x.author_name <> public_name(x.author_id);
update margin_notes x set author_name = public_name(x.author_id) from auth.users u
  where u.id = x.author_id and x.author_name = split_part(u.email, '@', 1) and x.author_name <> public_name(x.author_id);
alter table referee_reports disable trigger referee_reports_guard;
update referee_reports x set referee_name = public_name(x.referee_id) from auth.users u
  where u.id = x.referee_id and x.referee_name = split_part(u.email, '@', 1) and x.referee_name <> public_name(x.referee_id);
alter table referee_reports enable trigger referee_reports_guard;

create trigger signed_by_author before insert or update on ideas for each row execute function signed_by_author();
create trigger signed_by_author before insert or update on margin_notes for each row execute function signed_by_author();
create trigger signed_by_referee before insert or update on referee_reports for each row execute function signed_by_referee();
