-- One generic table for all tracked data
create table public.records (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid()
                     references auth.users (id) on delete cascade,
  type               text not null,
  payload            jsonb not null,
  schema_version     integer not null default 1,
  client_updated_at  timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted            boolean not null default false
);
 
-- Fast sync: "everything of this user changed since X"
create index records_user_sync_idx
  on public.records (user_id, server_updated_at);
 
-- Rules applied on every write
create or replace function public.records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Last write wins: silently ignore an older edit
    if new.client_updated_at <= old.client_updated_at then
      return null;
    end if;
    -- A record can never change its owner
    new.user_id := old.user_id;
  end if;
  -- The server clock stamps every change (sync cursor)
  new.server_updated_at := now();
  return new;
end;
$$;
 
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();
 
-- Row-level security: every user sees only their own rows
alter table public.records enable row level security;
 
grant select, insert, update on public.records to authenticated;
 
create policy "Users read own records"
  on public.records for select to authenticated
  using ((select auth.uid()) = user_id);
 
create policy "Users insert own records"
  on public.records for insert to authenticated
  with check ((select auth.uid()) = user_id);
 
create policy "Users update own records"
  on public.records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
 
-- Deliberately NO delete policy: the app never hard-deletes,
-- it sets deleted = true (tombstone) so deletions sync.
