-- Additive migration: scope website contact form submissions to stores and lock down contact_messages RLS.
-- NOT APPLIED LIVE. Dry-run verified only; requires founder approval before applying.

begin;

alter table public.contact_messages
  add column if not exists store_id uuid references public.stores(id) on delete cascade;

create index if not exists idx_contact_messages_store_created
  on public.contact_messages (store_id, created_at desc)
  where store_id is not null;

alter table public.contact_messages enable row level security;

drop policy if exists "Allow insert for anyone" on public.contact_messages;
drop policy if exists "Allow select for all authenticated users" on public.contact_messages;
drop policy if exists "Allow update for all authenticated users" on public.contact_messages;

create policy "contact_messages_admin_select"
  on public.contact_messages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

create policy "contact_messages_admin_update"
  on public.contact_messages
  for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

commit;
