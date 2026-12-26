-- The date on a paper, an idea, a comment, a margin note or a referee report is the day it was really posted.
--
-- The database took whatever date it was sent. The site never sends a wrong one, but a request made by hand could post
-- an idea dated 2099, which then sits at the top of "newest" for good, or a comment from before the paper existed.
-- Now a new row is dated when it arrives, and its date can't be changed afterwards.
--
-- Only for rows sent by a visitor or somebody signed in: you, in the SQL editor, can still set any date. Rows already
-- there aren't touched. Doesn't need any other migration. Safe to run again: the functions are replaced, and each
-- trigger is dropped and made again.

create or replace function dated_on_arrival() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.created_at := case when tg_op = 'INSERT' then now() else old.created_at end;
  end if;
  return new;
end $$;

create or replace function published_on_arrival() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.published_at := case when tg_op = 'INSERT' then now() else old.published_at end;
  end if;
  return new;
end $$;

drop trigger if exists dated_on_arrival on ideas;
create trigger dated_on_arrival before insert or update on ideas for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on comments;
create trigger dated_on_arrival before insert or update on comments for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on margin_notes;
create trigger dated_on_arrival before insert or update on margin_notes for each row execute function dated_on_arrival();
drop trigger if exists dated_on_arrival on referee_reports;
create trigger dated_on_arrival before insert or update on referee_reports for each row execute function dated_on_arrival();
drop trigger if exists published_on_arrival on publications;
create trigger published_on_arrival before insert or update on publications for each row execute function published_on_arrival();
