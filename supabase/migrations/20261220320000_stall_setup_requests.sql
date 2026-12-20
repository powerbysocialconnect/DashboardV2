-- Paid Stall Setup Service: tracks owner-booked setup requests that grant
-- temporary (14-day) admin-edit access to a stall.

create table if not exists public.stall_setup_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  stripe_session_id text unique,
  stripe_payment_intent_id text,
  amount_minor integer,
  currency text not null default 'GBP',
  package text not null default 'items'
    check (package in ('items', 'styled')),
  items_added_by_admin integer not null default 0
    check (items_added_by_admin >= 0),
  notes text,
  status text not null default 'paid'
    check (status in ('paid', 'in_progress', 'done', 'closed')),
  paid_at timestamptz not null default now(),
  access_until timestamptz not null,
  started_at timestamptz,
  completed_at timestamptz,
  completed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete set null,
  is_founder_override boolean not null default false,
  override_reason text,
  override_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stall_setup_requests_store_status
  on public.stall_setup_requests (store_id, status, access_until desc);

create index if not exists idx_stall_setup_requests_owner
  on public.stall_setup_requests (owner_id, created_at desc);

alter table public.stall_setup_requests
  add column if not exists package text not null default 'items';
alter table public.stall_setup_requests
  add column if not exists items_added_by_admin integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'stall_setup_requests_package_check'
  ) then
    alter table public.stall_setup_requests
      add constraint stall_setup_requests_package_check check (package in ('items', 'styled'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'stall_setup_requests_items_added_by_admin_check'
  ) then
    alter table public.stall_setup_requests
      add constraint stall_setup_requests_items_added_by_admin_check check (items_added_by_admin >= 0);
  end if;
end $$;

alter table public.stall_setup_requests enable row level security;

drop policy if exists "Stall owners can view their own setup requests" on public.stall_setup_requests;
create policy "Stall owners can view their own setup requests"
  on public.stall_setup_requests
  for select
  to authenticated
  using (owner_id = auth.uid());

comment on table public.stall_setup_requests is
  'Paid Stall Setup Service bookings. Grants temporary admin-edit access to a stall while status is paid/in_progress and access_until > now().';

create or replace function public.claim_stall_setup_item_slot(
  p_request_id uuid,
  p_max_items integer default 20
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  update public.stall_setup_requests
     set items_added_by_admin = items_added_by_admin + 1,
         updated_at = now()
   where id = p_request_id
     and status in ('paid', 'in_progress')
     and access_until > now()
     and items_added_by_admin < p_max_items;
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

create or replace function public.release_stall_setup_item_slot(
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.stall_setup_requests
     set items_added_by_admin = greatest(0, items_added_by_admin - 1),
         updated_at = now()
   where id = p_request_id;
end;
$$;

revoke all on function public.claim_stall_setup_item_slot(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_stall_setup_item_slot(uuid, integer) to service_role;

revoke all on function public.release_stall_setup_item_slot(uuid) from public, anon, authenticated;
grant execute on function public.release_stall_setup_item_slot(uuid) to service_role;
