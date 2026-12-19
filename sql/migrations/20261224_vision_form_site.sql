-- 20261224_vision_form_site.sql
-- A vision form says which of the owner's sites it is for. Before this, the build and the
-- plan check both used the owner's newest site, so an owner with a website and a store could
-- have the wrong one rebuilt or the wrong plan checked.
--
-- 1) vision_forms.store_id: the site the form is for (empty on older forms; no backfill).
-- 2) attach_vision_form_site: the site must belong to the form's owner, whoever writes it.
--    The form's address follows the site. A new form that only names an address is linked to
--    the owner's site with that address.
-- 3) get_effective_access_plan(user, site): the same order as the one-argument version, but
--    for that site. The account's own plan counts only when no other site of the owner holds a plan.
-- 4) check_vision_form_entitlement uses the form's site when it has one.
--
-- Apply BEFORE the dashboard and main site code that sends store_id. Safe with the old code.
-- Roll back: restore check_vision_form_entitlement from 20261206/20261207 (the version that calls
-- get_effective_access_plan(auth.uid())), then
--   DROP TRIGGER attach_vision_form_site ON public.vision_forms;
--   DROP FUNCTION public.attach_vision_form_site(), public.get_effective_access_plan(uuid, uuid);
--   ALTER TABLE public.vision_forms DROP COLUMN store_id;

BEGIN;

ALTER TABLE public.vision_forms
  ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS vision_forms_store_id_idx ON public.vision_forms (store_id);
COMMENT ON COLUMN public.vision_forms.store_id IS
  'The site this form is for. Always one of the form owner''s own sites (attach_vision_form_site).';

CREATE OR REPLACE FUNCTION public.attach_vision_form_site()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_subdomain text;
BEGIN
  IF NEW.store_id IS NULL THEN
    IF TG_OP = 'INSERT' AND NULLIF(btrim(NEW.subdomain), '') IS NOT NULL THEN
      SELECT s.id INTO NEW.store_id
      FROM public.stores s
      WHERE s.owner_id = NEW.user_id AND lower(s.subdomain) = lower(btrim(NEW.subdomain))
      LIMIT 1;
    END IF;
    RETURN NEW;
  END IF;

  SELECT s.subdomain INTO v_subdomain
  FROM public.stores s
  WHERE s.id = NEW.store_id AND s.owner_id = NEW.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The site does not belong to the owner of this vision form' USING ERRCODE = '42501';
  END IF;
  NEW.subdomain := COALESCE(v_subdomain, NEW.subdomain);
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.attach_vision_form_site() FROM PUBLIC, anon, authenticated;

-- Triggers run in name order: the site is known before check_vision_form_entitlement runs.
DROP TRIGGER IF EXISTS attach_vision_form_site ON public.vision_forms;
CREATE TRIGGER attach_vision_form_site
  BEFORE INSERT OR UPDATE OF store_id, user_id ON public.vision_forms
  FOR EACH ROW EXECUTE FUNCTION public.attach_vision_form_site();

CREATE OR REPLACE FUNCTION public.get_effective_access_plan(p_user_id uuid, p_store_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH site_plans AS (
    SELECT s.id, pl.slug
    FROM public.stores s
    JOIN public.plans pl ON pl.slug = public.normalize_entitlement_plan(s.current_plan_name)
    WHERE s.owner_id = p_user_id
  )
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store_id AND s.owner_id = p_user_id) THEN NULL
    ELSE COALESCE(
      (SELECT plan_slug FROM public.get_active_admin_plan_override(p_user_id)),
      (SELECT slug FROM site_plans WHERE id = p_store_id),
      -- No site holds a plan, so the one-argument version can only answer with the account's own plan.
      CASE WHEN NOT EXISTS (SELECT 1 FROM site_plans) THEN public.get_effective_access_plan(p_user_id) END
    )
  END;
$function$;
REVOKE ALL ON FUNCTION public.get_effective_access_plan(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_effective_access_plan(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.check_vision_form_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_plan text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin IS TRUE) THEN
    RETURN NEW;
  END IF;

  v_plan := CASE
    WHEN NEW.store_id IS NULL THEN public.get_effective_access_plan(auth.uid())
    ELSE public.get_effective_access_plan(auth.uid(), NEW.store_id)
  END;
  IF NEW.user_id IS DISTINCT FROM auth.uid() OR v_plan IS NULL THEN
    RAISE EXCEPTION 'An active plan is required to submit a vision form' USING ERRCODE = '42501';
  END IF;

  IF NEW.template_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.templates t
    WHERE t.id::text = NEW.template_id::text AND (
      COALESCE(jsonb_array_length(to_jsonb(t.required_subscription_plans)), 0) = 0
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(to_jsonb(t.required_subscription_plans)) AS requirement(plan)
        WHERE public.normalize_entitlement_plan(requirement.plan) = v_plan
      )
    )
  ) THEN
    RAISE EXCEPTION 'The selected template requires another plan' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

COMMIT;
