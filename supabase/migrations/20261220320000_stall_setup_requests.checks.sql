-- Verification checks for 20261220320000_stall_setup_requests.sql
do $$
begin
  if to_regclass('public.stall_setup_requests') is null then
    raise exception 'stall_setup_requests table missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stall_setup_requests' and column_name = 'package'
  ) then
    raise exception 'stall_setup_requests.package column missing';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stall_setup_requests' and column_name = 'items_added_by_admin'
  ) then
    raise exception 'stall_setup_requests.items_added_by_admin column missing';
  end if;

  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'stall_setup_requests' and c.relrowsecurity = true
  ) then
    raise exception 'RLS not enabled on stall_setup_requests';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public' and tablename = 'stall_setup_requests'
      and indexname = 'idx_stall_setup_requests_store_status'
  ) then
    raise exception 'idx_stall_setup_requests_store_status missing';
  end if;
end $$;
