-- Product pages: one read check per option table instead of nested rules.
--
-- Why: each option table had two SELECT policies whose subqueries read products, stores and profiles. Those tables
-- have policies of their own, so Postgres unfolded dozens of nested subplans while PLANNING every storefront read, even
-- for a product without options. With a few buyers at once that passed the 3 second limit for visitors
-- (57014 "canceling statement due to statement timeout").
--
-- Who can read what does not change. A SECURITY DEFINER function is planned on its own, so nothing unfolds.
-- It answers only "may the caller read this row", which the caller can already learn by reading it.
--
-- Stands on its own: no app change needed. Undo: supabase/rollbacks/20261221160000_product_option_read_rules.sql

set lock_timeout = '5s';

-- plpgsql on purpose: it keeps its plan for the whole connection. A SQL function that calls another one is planned
-- again for every row, about 1 ms each, which a large catalogue would feel. For the same reason the stall member
-- check is written out here and does not call is_stall_member().
create or replace function public.can_read_product_options(p_product_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  me uuid := auth.uid();
begin
  return exists (
    select 1
    from public.products p
    join public.stores s on s.id = p.store_id
    where p.id = p_product_id
      and (
        (
          public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) in ('active', 'paused_checkout')
          and (
            (p.status = 'active' and p.visibility <> 'hidden')
            or exists (
              select 1 from public.stall_members m
              where m.store_id = p.store_id and m.user_id = me and m.status = 'active'
            )
          )
        )
        or s.owner_id = me
        or exists (select 1 from public.profiles a where a.id = me and a.is_admin = true)
      )
  );
end;
$$;

create or replace function public.can_read_option_group(p_group_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  return public.can_read_product_options((select g.product_id from public.product_option_groups g where g.id = p_group_id));
end;
$$;

create or replace function public.can_read_variant(p_variant_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  return public.can_read_product_options((select v.product_id from public.product_variants v where v.id = p_variant_id));
end;
$$;

revoke all on function public.can_read_product_options(uuid) from public;
revoke all on function public.can_read_option_group(uuid) from public;
revoke all on function public.can_read_variant(uuid) from public;
grant execute on function public.can_read_product_options(uuid) to anon, authenticated, service_role;
grant execute on function public.can_read_option_group(uuid) to anon, authenticated, service_role;
grant execute on function public.can_read_variant(uuid) to anon, authenticated, service_role;

drop policy if exists option_groups_public_read on public.product_option_groups;
drop policy if exists option_groups_select_own on public.product_option_groups;
drop policy if exists option_groups_read on public.product_option_groups;
create policy option_groups_read on public.product_option_groups
  for select using (public.can_read_product_options(product_id));

drop policy if exists option_values_public_read on public.product_option_values;
drop policy if exists option_values_select_own on public.product_option_values;
drop policy if exists option_values_read on public.product_option_values;
create policy option_values_read on public.product_option_values
  for select using (public.can_read_option_group(option_group_id));

drop policy if exists variants_public_read on public.product_variants;
drop policy if exists variants_select_own on public.product_variants;
drop policy if exists variants_read on public.product_variants;
create policy variants_read on public.product_variants
  for select using (public.can_read_product_options(product_id));

drop policy if exists variant_options_public_read on public.product_variant_options;
drop policy if exists variant_options_select_own on public.product_variant_options;
drop policy if exists variant_options_read on public.product_variant_options;
create policy variant_options_read on public.product_variant_options
  for select using (public.can_read_variant(variant_id));

reset lock_timeout;
