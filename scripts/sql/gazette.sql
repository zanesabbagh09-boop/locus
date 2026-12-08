-- locus, part four: the gazette by email.
-- Paste the whole file into Supabase's SQL editor and run it. Safe to run more than once.
-- It only makes the list of who asked for it. Sending also needs three settings on the host (Vercel):
--   RESEND_API_KEY              a key from resend.com (with locus.pub verified there as a sending domain)
--   SUPABASE_SERVICE_ROLE_KEY   from Supabase → Settings → API (so the sender can read the list)
--   CRON_SECRET                 any long random string (so only the Monday timer can press "send")
-- Run this once those are set: as soon as the list exists, the gazette page offers "email it to me".
-- (Until all three are set, nothing is sent.)

-- Who gets it. One row per person, with the address their account signed in with (so nobody can be signed
-- up by someone else), and a private token that their unsubscribe link carries.
create table if not exists gazette_subscribers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table gazette_subscribers enable row level security;
drop policy if exists "see your own subscription" on gazette_subscribers;
create policy "see your own subscription" on gazette_subscribers for select to authenticated using (user_id = auth.uid());
drop policy if exists "subscribe yourself, with your own address" on gazette_subscribers;
create policy "subscribe yourself, with your own address" on gazette_subscribers for insert to authenticated
  with check (user_id = auth.uid() and lower(email) = lower(auth.jwt() ->> 'email'));
drop policy if exists "unsubscribe yourself" on gazette_subscribers;
create policy "unsubscribe yourself" on gazette_subscribers for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on gazette_subscribers to authenticated;
grant select on gazette_subscribers to anon; -- (no policy for anon: it sees no rows, only that the list exists)

-- Which weeks have gone out, so an issue is never sent twice. Only the sender (the service role) touches it.
create table if not exists gazette_sent (
  week text primary key,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0
);
alter table gazette_sent enable row level security;

-- The link at the bottom of every issue: it unsubscribes whoever holds that token, signed in or not.
create or replace function gazette_unsubscribe(t uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from gazette_subscribers where token = t;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function gazette_unsubscribe(uuid) from public;
grant execute on function gazette_unsubscribe(uuid) to anon, authenticated;
