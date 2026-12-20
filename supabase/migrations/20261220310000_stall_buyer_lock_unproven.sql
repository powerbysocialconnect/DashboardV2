-- Someone can sign up with a password on an email that is not theirs. Supabase keeps that password when an
-- emailed code confirms the sign-up, so an unconfirmed account is marked before the code is checked and
-- the password is removed once it is. A mark stays until the lock has run, so a failed lock is retried.
create table if not exists public.stall_buyer_locks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.stall_buyer_locks enable row level security;
revoke all on public.stall_buyer_locks from anon, authenticated;
grant all on public.stall_buyer_locks to service_role;

-- The stall-domain cookie lasts only as long as the sign-in it came from.
alter table public.stall_buyer_handoffs add column if not exists session_id uuid;

create or replace function public.stall_mark_unproven(p_email text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.stall_buyer_locks (user_id)
  select id from auth.users where lower(email) = lower(p_email) and email_confirmed_at is null
  on conflict do nothing;
$$;

create or replace function public.stall_lock_unproven_signins(p_user uuid, p_keep_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Waits for a sign-in that is being written right now, so the delete below sees it.
  perform 1 from auth.users where id = p_user for update;
  delete from public.stall_buyer_locks where user_id = p_user;
  if not found then return; end if;
  update auth.users set encrypted_password = '', updated_at = now() where id = p_user;
  delete from auth.sessions where user_id = p_user and id is distinct from p_keep_session;
end;
$$;

create or replace function public.stall_session_alive(p_user uuid, p_session uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions
    where id = p_session and user_id = p_user and (not_after is null or not_after > now())
  );
$$;

create or replace function public.stall_end_session(p_user uuid, p_session uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where id = p_session and user_id = p_user;
$$;

revoke all on function public.stall_mark_unproven(text) from public, anon, authenticated;
revoke all on function public.stall_lock_unproven_signins(uuid, uuid) from public, anon, authenticated;
revoke all on function public.stall_session_alive(uuid, uuid) from public, anon, authenticated;
revoke all on function public.stall_end_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.stall_mark_unproven(text) to service_role;
grant execute on function public.stall_lock_unproven_signins(uuid, uuid) to service_role;
grant execute on function public.stall_session_alive(uuid, uuid) to service_role;
grant execute on function public.stall_end_session(uuid, uuid) to service_role;
