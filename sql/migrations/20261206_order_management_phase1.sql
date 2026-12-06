-- Order Management Phase 1 migration.
-- NOT APPLIED LIVE. Requires Sage review + founder approval before applying to lsfyeemzwegsakcosmxa.

begin;

alter table public.orders
  add column if not exists status_token text,
  add column if not exists payment_status text not null default 'pending',
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text;

update public.orders
set status_token = encode(extensions.gen_random_bytes(24), 'hex')
where status_token is null;

alter table public.orders
  alter column status_token set default encode(extensions.gen_random_bytes(24), 'hex'),
  alter column status_token set not null;

create unique index if not exists idx_orders_status_token
  on public.orders (status_token);

update public.orders
set payment_status = case
  when refund_status = 'full' or status = 'refunded' then 'refunded'
  when refund_status = 'partial' then 'partially_refunded'
  when status = 'failed' then 'failed'
  when status in ('paid', 'processing', 'shipped', 'delivered') then 'paid'
  else 'pending'
end;

create index if not exists idx_store_events_order_created
  on public.store_events (order_id, created_at desc)
  where order_id is not null;

commit;
