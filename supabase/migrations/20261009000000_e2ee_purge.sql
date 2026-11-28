-- Remove readable rows after the data was encrypted (called by the client at the end of the encryption migration).
--
-- The app has no permission to delete rows (deletions are tombstones). This function is the one exception:
-- it deletes only the CALLING user's readable rows, and it refuses unless that user already has at least
-- as many encrypted rows as readable ones, so it can never remove data that has no encrypted copy.

create or replace function public.purge_plain_records()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  n_enc integer;
  n_pl  integer;
  n_del integer;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  select count(*) into n_enc from public.records where user_id = uid and type = 'enc';
  select count(*) into n_pl  from public.records where user_id = uid and type not in ('enc', 'key_envelope');
  if n_enc = 0 then
    raise exception 'no encrypted rows for this account: nothing deleted';
  end if;
  if n_enc < n_pl then
    raise exception 'only % encrypted rows for % readable rows: nothing deleted', n_enc, n_pl;
  end if;
  delete from public.records where user_id = uid and type not in ('enc', 'key_envelope');
  get diagnostics n_del = row_count;
  return n_del;
end;
$$;

revoke all on function public.purge_plain_records() from public, anon;
grant execute on function public.purge_plain_records() to authenticated;
