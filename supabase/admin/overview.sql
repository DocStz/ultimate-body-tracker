-- UBT overview: the usage monitor for the operator.
--
-- Run in Supabase → SQL Editor and save it there as "UBT overview". Read-only: it changes nothing.
-- One table: the first row covers the whole instance, then one row per account, most recently active first.
-- Look at it weekly. The column "flag" names what needs an action.
--
--   Database above 400 MB of 500 MB (free plan)  → time for the paid plan
--   Account at 80 % of the 200,000-record limit   → check whether something loops
--   Address never confirmed after 30 days         → delete (privacy notice)
--   No login for 12 months                        → send the reminder, then delete (privacy notice)
--
-- Content stays unread: the query counts rows and bytes only. Encrypted rows could not be read anyway.

with
acc as (
  select u.id, u.email, u.created_at, u.email_confirmed_at, u.last_sign_in_at
  from auth.users u
),
rec as (
  select r.user_id,
         count(*)                                                    as n_all,
         count(*) filter (where not r.deleted)                       as n_live,
         count(*) filter (where r.type = 'enc')                      as n_enc,
         count(*) filter (where r.type not in ('enc', 'key_envelope')) as n_plain,
         sum(pg_column_size(r.*))                                    as bytes,
         max(r.server_updated_at)                                    as last_write
  from public.records r
  group by r.user_id
),
per as (
  select a.*,
         coalesce(r.n_all, 0)   as n_all,
         coalesce(r.n_live, 0)  as n_live,
         coalesce(r.n_enc, 0)   as n_enc,
         coalesce(r.n_plain, 0) as n_plain,
         coalesce(r.bytes, 0)   as bytes,
         r.last_write,
         greatest(a.last_sign_in_at, r.last_write) as last_active
  from acc a
  left join rec r on r.user_id = a.id
),
inst as (
  select pg_database_size(current_database()) as db_bytes,
         (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o) as file_bytes,
         (select count(*) from public.records where user_id not in (select id from auth.users)) as orphans
),
rows as (
  -- whole instance
  select 0 as sort, null::timestamptz as active_sort,
    'ALL · ' || count(*) || ' accounts'                                      as account,
    count(*) filter (where email_confirmed_at is not null) || ' confirmed · '
      || count(*) filter (where last_active > now() - interval '7 days')  || ' active 7 d · '
      || count(*) filter (where last_active > now() - interval '30 days') || ' active 30 d'
                                                                              as activity,
    to_char(min(created_at) at time zone 'Europe/Berlin', 'YYYY-MM-DD')      as created,
    to_char(max(last_sign_in_at) at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI') as last_login,
    to_char(max(last_write) at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI')      as last_write,
    sum(n_all)::text                                                          as records,
    sum(n_live)::text                                                         as live,
    count(*) filter (where n_enc > 0) || ' of ' || count(*)                   as encrypted,
    round(sum(bytes) / 1048576.0, 1)::text                                    as data_mb,
    'DB ' || round((select db_bytes from inst) / 1048576.0, 1) || ' of 500 MB ('
      || round((select db_bytes from inst) * 100.0 / (500 * 1048576), 1) || ' %) · files '
      || round((select file_bytes from inst) / 1048576.0, 1) || ' of 1024 MB'   as limit_used,
    concat_ws(' · ',
      case when (select db_bytes from inst) > 400 * 1048576 then 'UPGRADE: database above 400 MB' end,
      case when (select orphans from inst) > 0 then (select orphans from inst) || ' records without account' end,
      case when count(*) filter (where email_confirmed_at is null and created_at < now() - interval '30 days') > 0
           then count(*) filter (where email_confirmed_at is null and created_at < now() - interval '30 days')
                || ' to delete (unconfirmed)' end,
      case when count(*) filter (where coalesce(last_active, created_at) < now() - interval '12 months') > 0
           then count(*) filter (where coalesce(last_active, created_at) < now() - interval '12 months')
                || ' to delete (no login 12 months)' end
    )                                                                         as flag
  from per

  union all

  -- one row per account
  select 1, last_active,
    email,
    case
      when email_confirmed_at is null                       then 'not confirmed'
      when last_active > now() - interval '7 days'          then 'active 7 d'
      when last_active > now() - interval '30 days'         then 'active 30 d'
      when last_active is null                              then 'never logged in'
      else 'idle ' || (current_date - (last_active at time zone 'Europe/Berlin')::date) || ' d'
    end,
    to_char(created_at at time zone 'Europe/Berlin', 'YYYY-MM-DD'),
    to_char(last_sign_in_at at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'),
    to_char(last_write at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'),
    n_all::text,
    n_live::text,
    case when n_enc > 0 and n_plain = 0 then 'yes'
         when n_enc > 0                 then 'partly (' || n_plain || ' readable)'
         when n_plain > 0               then 'no'
         else '–' end,
    round(bytes / 1048576.0, 2)::text,
    round(n_all * 100.0 / 200000, 1) || ' % of 200,000',
    concat_ws(' · ',
      case when n_all >= 160000 then 'NEAR LIMIT' end,
      case when email_confirmed_at is null and created_at < now() - interval '30 days'
           then 'DELETE: unconfirmed > 30 d' end,
      case when coalesce(last_active, created_at) < now() - interval '12 months'
           then 'DELETE: no login 12 months (reminder first)' end
    )
  from per
)
select account, activity, created, last_login, last_write, records, live, encrypted, data_mb, limit_used, flag
from rows
order by sort, active_sort desc nulls last, account;
