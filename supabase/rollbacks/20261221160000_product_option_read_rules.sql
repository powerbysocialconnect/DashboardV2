-- Undo 20261221160000_product_option_read_rules.sql: puts back the 8 old read rules, exactly as in the baseline.
-- Kept outside supabase/migrations on purpose, so no tool ever runs it as a migration. The app code needs no change either way.
-- Run in one transaction: psql -1 -f this_file

set local lock_timeout = '5s';

drop policy if exists option_groups_read on public.product_option_groups;
drop policy if exists option_values_read on public.product_option_values;
drop policy if exists variants_read on public.product_variants;
drop policy if exists variant_options_read on public.product_variant_options;

CREATE POLICY option_groups_public_read ON public.product_option_groups FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.products p
  WHERE ((p.id = product_option_groups.product_id) AND public.is_store_publicly_accessible(p.store_id)))));

CREATE POLICY option_groups_select_own ON public.product_option_groups FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_option_groups.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));

CREATE POLICY option_values_public_read ON public.product_option_values FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND public.is_store_publicly_accessible(p.store_id)))));

CREATE POLICY option_values_select_own ON public.product_option_values FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ((public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));

CREATE POLICY variants_public_read ON public.product_variants FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.products p
  WHERE ((p.id = product_variants.product_id) AND public.is_store_publicly_accessible(p.store_id)))));

CREATE POLICY variants_select_own ON public.product_variants FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_variants.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));

CREATE POLICY variant_options_public_read ON public.product_variant_options FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.product_variants v
     JOIN public.products p ON ((p.id = v.product_id)))
  WHERE ((v.id = product_variant_options.variant_id) AND public.is_store_publicly_accessible(p.store_id)))));

CREATE POLICY variant_options_select_own ON public.product_variant_options FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ((public.product_variants v
     JOIN public.products p ON ((v.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((v.id = product_variant_options.variant_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));

drop function if exists public.can_read_variant(uuid);
drop function if exists public.can_read_option_group(uuid);
drop function if exists public.can_read_product_options(uuid);
