-- Draft for Sage and founder review. Do not apply to the live project.
-- Add guards alongside the existing store lifecycle triggers. Existing rows are unchanged.
begin;

create or replace function public.guard_storefront_access_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'service_role'
     or (auth.role() is null and auth.uid() is null and session_user in ('postgres', 'supabase_admin'))
     or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.access_mode := 'password';
    new.storefront_password_version := 0;
    new.storefront_password_set_at := null;
  elsif (new.storefront_password_version, new.storefront_password_set_at)
        is distinct from (old.storefront_password_version, old.storefront_password_set_at) then
    raise exception 'Storefront password metadata is server-managed' using errcode = '42501';
  elsif new.access_mode is distinct from old.access_mode then
    -- A direct owner toggle still invalidates previously issued access cookies.
    new.storefront_password_version := coalesce(old.storefront_password_version, 0) + 1;
  end if;

  return new;
end;
$$;

create or replace function public.guard_vision_publication_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'service_role'
     or (auth.role() is null and auth.uid() is null and session_user in ('postgres', 'supabase_admin'))
     or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.is_published := false;
    new.is_launched := false;
    new.launched_at := null;
  elsif (new.is_published, new.is_launched, new.launched_at)
        is distinct from (old.is_published, old.is_launched, old.launched_at)
        or ((old.is_published is true or old.is_launched is true)
            and (new.user_id, new.subdomain) is distinct from (old.user_id, old.subdomain)) then
    raise exception 'Vision publication fields are server-managed' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_storefront_access_fields on public.stores;
create trigger guard_storefront_access_fields before insert or update on public.stores
  for each row execute function public.guard_storefront_access_fields();

drop trigger if exists guard_vision_publication_fields on public.vision_forms;
create trigger guard_vision_publication_fields before insert or update on public.vision_forms
  for each row execute function public.guard_vision_publication_fields();

revoke all on function public.guard_storefront_access_fields() from public;
revoke all on function public.guard_vision_publication_fields() from public;

commit;
