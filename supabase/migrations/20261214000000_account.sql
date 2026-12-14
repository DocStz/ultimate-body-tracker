-- Account functions: a user can delete their own account, and one account cannot fill the database.
-- Run once in Supabase → SQL Editor. Safe to run again.

-- 1. Delete the calling user's account ------------------------------------------------------------
--
-- The app has no permission to delete rows or users. This function is the one way an account goes:
-- it removes only the CALLING user's records and login, and only if the address passed in matches
-- that user's address, so a stray call can never delete an account.

create or replace function public.delete_own_account(confirm_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  mail text;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  select u.email into mail from auth.users u where u.id = uid;
  if mail is null or confirm_email is null or lower(btrim(confirm_email)) <> lower(mail) then
    raise exception 'the address does not match this account: nothing deleted';
  end if;
  delete from public.records where user_id = uid;
  -- removes the login, its sessions and identities; any record that slipped in meanwhile goes with it (foreign key)
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account(text) from public, anon;
grant execute on function public.delete_own_account(text) to authenticated;

-- 2. Record limit per account --------------------------------------------------------------------
--
-- 200,000 records is more than a decade of heavy daily use (deleted records count, they stay as markers).
-- The check runs once per upload, not once per row, and refuses the upload that would cross the limit.
-- Changes to existing records are never refused.

create or replace function public.records_limit_check()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  u   uuid;
  n   bigint;
  lim constant integer := 200000;
begin
  for u in select distinct user_id from new_rows loop
    select count(*) into n from public.records where user_id = u;
    if n > lim then
      raise exception 'record limit reached: this account would hold % records, the limit is %', n, lim
        using errcode = 'P0001';
    end if;
  end loop;
  return null;
end;
$$;

drop trigger if exists records_limit_check on public.records;
create trigger records_limit_check
  after insert on public.records
  referencing new table as new_rows
  for each statement execute function public.records_limit_check();
