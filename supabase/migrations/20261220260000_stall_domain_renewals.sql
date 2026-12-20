-- Year-2 renewals for stall domains: remember which reminders were sent (no automatic charge or registrar renewal).
alter table public.stall_domain_orders
  add column if not exists renewal_owner_reminded_at timestamptz,
  add column if not exists renewal_admin_alerted_at timestamptz,
  add column if not exists admin_alerted_at timestamptz;
