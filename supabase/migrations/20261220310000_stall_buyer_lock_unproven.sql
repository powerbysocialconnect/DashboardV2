-- Proving an email for the first time locks out whoever set a password on it before that proof.
-- Supabase keeps the password when an emailed code confirms a password sign-up, so we remove it here.
create or replace function public.stall_lock_unproven_signins(p_user uuid, p_keep_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users set encrypted_password = '', updated_at = now() where id = p_user;
  delete from auth.sessions where user_id = p_user and id is distinct from p_keep_session;
end;
$$;

revoke all on function public.stall_lock_unproven_signins(uuid, uuid) from public, anon, authenticated;
grant execute on function public.stall_lock_unproven_signins(uuid, uuid) to service_role;
