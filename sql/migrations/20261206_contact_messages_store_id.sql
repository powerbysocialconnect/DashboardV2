-- Additive migration: scope website contact form submissions to stores.
-- NOT APPLIED LIVE. Dry-run verified only; requires founder approval before applying.

begin;

alter table public.contact_messages
  add column if not exists store_id uuid references public.stores(id) on delete cascade;

create index if not exists idx_contact_messages_store_created
  on public.contact_messages (store_id, created_at desc)
  where store_id is not null;

commit;
