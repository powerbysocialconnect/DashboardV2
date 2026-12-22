-- Lets a password sign-in count on stalls after one emailed code. email_confirmed_at is not enough: the owner may have
-- confirmed an account that someone else registered, whose password still works. So the password itself is remembered,
-- together with the email, when the person using it also enters a code sent to that email.
-- Changing the password or the email makes the stored value stale, and Supabase ends the other sessions.
-- Additive only. Until this has run, password sign-ins are simply asked for a code each time.
alter table public.stall_buyer_accounts add column if not exists password_proof text;

create or replace function public.stall_password_mark(p_email text, p_password text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(lower(p_email) || ':' || p_password, 'UTF8')), 'hex');
$$;

-- p_session must be a sign-in made with the current password. It stops matching as soon as the password changes.
create or replace function public.stall_prove_password(p_user uuid, p_session uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with proved as (
    update public.stall_buyer_accounts a
       set password_proof = public.stall_password_mark(u.email, u.encrypted_password)
      from auth.users u
     where a.user_id = p_user and u.id = p_user
       and lower(u.email) = a.proven_email
       and coalesce(u.encrypted_password, '') <> ''
       and public.stall_session_alive(p_user, p_session)
    returning 1
  )
  select exists (select 1 from proved);
$$;

create or replace function public.stall_password_proven(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.stall_buyer_accounts a
      join auth.users u on u.id = a.user_id
     where a.user_id = p_user
       and lower(u.email) = a.proven_email
       and coalesce(u.encrypted_password, '') <> ''
       and a.password_proof = public.stall_password_mark(u.email, u.encrypted_password)
  );
$$;

revoke all on function public.stall_password_mark(text, text) from public, anon, authenticated;
revoke all on function public.stall_prove_password(uuid, uuid) from public, anon, authenticated;
revoke all on function public.stall_password_proven(uuid) from public, anon, authenticated;
grant execute on function public.stall_prove_password(uuid, uuid) to service_role;
grant execute on function public.stall_password_proven(uuid) to service_role;
