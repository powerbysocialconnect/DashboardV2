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

alter table public.stall_setup_requests enable row level security;

drop policy if exists "Stall owners can view their own setup requests" on public.stall_setup_requests;
create policy "Stall owners can view their own setup requests"
  on public.stall_setup_requests
  for select
  to authenticated
  using (owner_id = auth.uid());

comment on table public.stall_setup_requests is
  'Paid Stall Setup Service bookings. Grants temporary admin-edit access to a stall while status is paid/in_progress and access_until > now().';
