begin;

-- 1) Remove the open policies
drop policy if exists "Public can select customers"              on public.customers;
drop policy if exists "Allow anonymous customer creation"        on public.customers;
drop policy if exists "Allow public read-only access to discounts" on public.discounts;
drop policy if exists "Allow all select"                         on public.vision_forms;
drop policy if exists "Public can insert orders"                 on public.orders;
drop policy if exists "Public can insert order_items"            on public.order_items;

-- 2) Scoped replacements (authenticated only)
create policy "Store owners can read their customers" on public.customers
  for select to authenticated
  using (exists (select 1 from public.stores s where s.id = customers.store_id and s.owner_id = auth.uid()));
create policy "Admins can read all customers" on public.customers
  for select to authenticated using (public.is_admin());

create policy "Admins can read all discounts" on public.discounts
  for select to authenticated using (public.is_admin());

create policy "Users can read own vision forms" on public.vision_forms
  for select to authenticated using (user_id = auth.uid());
create policy "Admins can read all vision forms" on public.vision_forms
  for select to authenticated using (public.is_admin());

-- 3) Grants: anon gets nothing on these tables; nobody but service gets TRUNCATE/TRIGGER/REFERENCES
revoke all on public.customers, public.vision_forms, public.discounts, public.orders, public.order_items from anon;
revoke truncate, trigger, references on public.customers, public.vision_forms, public.discounts, public.orders, public.order_items from authenticated;

-- 4) Addendum A: Only the server may set admin, plan or billing fields on profiles.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql set search_path = '' as $$
declare
  blocked boolean;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    blocked := new.is_admin is true
      or coalesce(new.subscription_status, 'inactive') <> 'inactive'
      or new.has_used_launch_store is true
      or new.has_used_starter_site is true
      or num_nonnulls(new.subscription_plan, new.subscription_frequency, new.subscription_current_period_end,
                      new.stripe_customer_id, new.stripe_subscription_id, new.launch_store_payment_date,
                      new.starter_site_payment_date, new.stripe_billing_checked_at,
                      new.stripe_subscription_created_at) > 0;
  else
    blocked := (new.is_admin, new.subscription_status, new.subscription_plan, new.subscription_frequency,
                new.subscription_current_period_end, new.stripe_customer_id, new.stripe_subscription_id,
                new.has_used_launch_store, new.has_used_starter_site, new.launch_store_payment_date,
                new.starter_site_payment_date, new.stripe_billing_checked_at, new.stripe_subscription_created_at)
      is distinct from
               (old.is_admin, old.subscription_status, old.subscription_plan, old.subscription_frequency,
                old.subscription_current_period_end, old.stripe_customer_id, old.stripe_subscription_id,
                old.has_used_launch_store, old.has_used_starter_site, old.launch_store_payment_date,
                old.starter_site_payment_date, old.stripe_billing_checked_at, old.stripe_subscription_created_at);
  end if;
  if blocked then
    raise exception 'Admin, plan and billing fields are server-managed' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges before insert or update on public.profiles
  for each row execute function public.protect_profile_privileges();
revoke truncate, trigger, references on public.profiles from anon, authenticated;

-- 5) Addendum B: Keep client sites that check the "site disabled" flag without signing in (aura) online.
--    Must come after "revoke all ... from anon". Only these two columns are readable.
grant select (subdomain, is_disabled) on public.vision_forms to anon;
drop policy if exists "Public can read site disabled flag" on public.vision_forms;
create policy "Public can read site disabled flag" on public.vision_forms for select to anon using (true);

commit;
