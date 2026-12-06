-- Baseline dumped from live Supabase lsfyeemzwegsakcosmxa at 2026-12-06T19:52Z (after 20261206_custom_storefront_content).
-- Newer migrations follow in timestamped supabase/migrations/*.sql files.

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.4
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: page_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.page_type AS ENUM (
    'standard',
    'contact',
    'faq',
    'custom'
);


--
-- Name: check_vision_form_entitlement(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_vision_form_entitlement() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_plan text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated'
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin IS TRUE) THEN
    RETURN NEW;
  END IF;

  v_plan := public.get_effective_access_plan(auth.uid());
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
$$;


--
-- Name: cleanup_expired_tokens(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cleanup_expired_tokens() RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
  DELETE FROM magic_link_tokens 
  WHERE expires_at < NOW() OR used = TRUE;
END;
$$;


--
-- Name: current_user_is_platform_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.current_user_is_platform_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_admin = true
  );
$$;


--
-- Name: decrement_order_item_stock(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decrement_order_item_stock(p_order_item_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_order_item RECORD;
  v_product_stock_id UUID;
  v_marker_exists BOOLEAN;
BEGIN
  SELECT
    oi.id,
    oi.order_id,
    oi.product_id,
    oi.variant_id,
    oi.quantity,
    o.store_id,
    o.customer_id
  INTO v_order_item
  FROM public.order_items AS oi
  JOIN public.orders AS o ON o.id = oi.order_id
  WHERE oi.id = p_order_item_id
  FOR UPDATE OF oi;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order item % was not found', p_order_item_id;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.store_events AS se
    WHERE se.order_id = v_order_item.order_id
      AND se.event_type = 'inventory.decremented'
      AND se.event_status = 'success'
      AND se.payload ->> 'order_item_id' = p_order_item_id::TEXT
  ) INTO v_marker_exists;

  IF v_marker_exists THEN
    RETURN FALSE;
  END IF;

  IF v_order_item.product_id IS NULL OR v_order_item.quantity IS NULL OR v_order_item.quantity <= 0 THEN
    RAISE EXCEPTION 'Order item % has invalid product or quantity', p_order_item_id;
  END IF;

  IF v_order_item.variant_id IS NOT NULL THEN
    UPDATE public.product_variants
    SET stock = GREATEST(COALESCE(stock, 0) - v_order_item.quantity, 0)
    WHERE id = v_order_item.variant_id
      AND product_id = v_order_item.product_id;

    IF NOT FOUND THEN
      UPDATE public.products AS p
      SET variants = (
        SELECT jsonb_agg(
          CASE
            WHEN entry.value ->> 'id' = v_order_item.variant_id::TEXT THEN
              jsonb_set(
                entry.value,
                '{stock}',
                to_jsonb(
                  GREATEST(
                    COALESCE(NULLIF(entry.value ->> 'stock', '')::INTEGER, 0)
                      - v_order_item.quantity,
                    0
                  )
                ),
                TRUE
              )
            ELSE entry.value
          END
          ORDER BY entry.ordinality
        )
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(p.variants) = 'array' THEN p.variants ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS entry(value, ordinality)
      )
      WHERE p.id = v_order_item.product_id
        AND jsonb_typeof(p.variants) = 'array'
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(p.variants) = 'array' THEN p.variants ELSE '[]'::jsonb END
          ) AS variant(value)
          WHERE variant.value ->> 'id' = v_order_item.variant_id::TEXT
        )
      RETURNING p.id INTO v_product_stock_id;

      IF v_product_stock_id IS NULL THEN
        RAISE EXCEPTION 'Variant % for product % was not found',
          v_order_item.variant_id, v_order_item.product_id;
      END IF;
    END IF;
  ELSE
    UPDATE public.products
    SET stock = stock - v_order_item.quantity
    WHERE id = v_order_item.product_id
      AND stock >= v_order_item.quantity
    RETURNING id INTO v_product_stock_id;

    IF v_product_stock_id IS NULL THEN
      RAISE EXCEPTION 'Insufficient or missing stock for product %', v_order_item.product_id;
    END IF;
  END IF;

  INSERT INTO public.store_events (
    store_id,
    order_id,
    customer_id,
    source,
    event_type,
    event_status,
    payload
  ) VALUES (
    v_order_item.store_id,
    v_order_item.order_id,
    v_order_item.customer_id,
    'system',
    'inventory.decremented',
    'success',
    jsonb_build_object(
      'order_item_id', p_order_item_id,
      'product_id', v_order_item.product_id,
      'variant_id', v_order_item.variant_id,
      'quantity', v_order_item.quantity
    )
  );

  RETURN TRUE;
END;
$$;


--
-- Name: decrement_product_stock(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.decrement_product_stock(p_product_id uuid, p_quantity integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.products
  SET stock = stock - p_quantity
  WHERE id = p_product_id AND stock >= p_quantity;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;


--
-- Name: disable_expired_grace_sites(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.disable_expired_grace_sites() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE public.stores
  SET billing_status = 'suspended',
      is_disabled = true
  WHERE billing_status = 'grace'
    AND grace_ends_at IS NOT NULL
    AND grace_ends_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;


--
-- Name: enforce_store_product_quota(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_store_product_quota() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_ent RECORD;
BEGIN
  PERFORM 1 FROM public.stores s WHERE s.id = NEW.store_id FOR UPDATE;
  SELECT * INTO v_ent FROM public.get_store_entitlements(NEW.store_id);

  IF v_ent.max_products IS NOT NULL AND v_ent.current_products >= v_ent.max_products THEN
    RAISE EXCEPTION 'QUOTA_EXCEEDED:products: limit % reached for plan %', v_ent.max_products, v_ent.plan_slug
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: get_active_admin_plan_override(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_active_admin_plan_override(p_user_id uuid) RETURNS TABLE(plan_slug text, expires_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT latest.plan_slug, latest.expires_at
  FROM (
    SELECT a.action, a.plan_slug, a.expires_at
    FROM public.admin_plan_override_audit a
    WHERE a.user_id = p_user_id
    ORDER BY a.id DESC LIMIT 1
  ) AS latest
  WHERE latest.action = 'set' AND latest.expires_at > now();
$$;


--
-- Name: get_effective_access_plan(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_effective_access_plan(p_user_id uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT COALESCE(
    (SELECT plan_slug FROM public.get_active_admin_plan_override(p_user_id)),
    (
      SELECT pl.slug
      FROM public.stores s
      JOIN public.plans pl ON pl.slug = public.normalize_entitlement_plan(s.current_plan_name)
      WHERE s.owner_id = p_user_id
      ORDER BY s.created_at DESC
      LIMIT 1
    ),
    (
      SELECT CASE
        WHEN normalized.plan NOT IN ('launch-store', 'starter-site')
             AND p.stripe_subscription_id IS NOT NULL
             AND p.subscription_status IN ('active', 'trialing')
             AND p.subscription_current_period_end > now()
          THEN normalized.plan
        WHEN normalized.plan = 'starter-site' AND purchase.site_valid THEN 'starter-site'
        WHEN purchase.store_valid THEN 'launch-store'
        WHEN purchase.site_valid THEN 'starter-site'
      END
      FROM public.profiles p
      CROSS JOIN LATERAL (SELECT public.normalize_entitlement_plan(p.subscription_plan) AS plan) AS normalized
      CROSS JOIN LATERAL (
        SELECT
          p.has_used_launch_store AND p.launch_store_payment_date + interval '2160 hours' > now() AS store_valid,
          p.has_used_starter_site AND p.starter_site_payment_date + interval '2160 hours' > now() AS site_valid
      ) AS purchase
      WHERE p.id = p_user_id
    )
  );
$$;


--
-- Name: get_my_admin_plan_override(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_admin_plan_override() RETURNS TABLE(plan_slug text, expires_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT * FROM public.get_active_admin_plan_override(auth.uid());
$$;


--
-- Name: get_store_entitlements(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_store_entitlements(p_store_id uuid) RETURNS TABLE(store_id uuid, plan_slug text, max_products integer, current_products integer)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_exists boolean;
  v_plan_raw text;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT true, s.current_plan_name
  INTO v_exists, v_plan_raw
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND OR NOT v_exists THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  v_slug := public.normalize_entitlement_plan(v_plan_raw);

  IF v_slug IS NOT NULL THEN
    SELECT p.slug, p.max_products
    INTO v_slug, v_max
    FROM public.plans p
    WHERE p.slug = v_slug;
  END IF;

  IF NOT FOUND OR v_slug IS NULL THEN
    v_slug := NULL;
    v_max := 0;
  END IF;

  SELECT COUNT(*)::integer INTO v_count FROM public.products pr WHERE pr.store_id = p_store_id;
  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$$;


--
-- Name: guard_products_custom_content(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_products_custom_content() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.custom_content IS DISTINCT FROM '{}'::jsonb THEN
      RAISE EXCEPTION 'products.custom_content can only be set through the dashboard API' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.custom_content IS DISTINCT FROM OLD.custom_content THEN
    RAISE EXCEPTION 'products.custom_content can only be changed through the dashboard API' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: guard_storefront_access_fields(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_storefront_access_fields() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: guard_vision_publication_fields(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_vision_publication_fields() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: handle_email_confirmation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_email_confirmation() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND OLD.email_confirmed_at IS NULL THEN
    UPDATE public.profiles 
    SET email_verified = TRUE, updated_at = NOW()
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: handle_new_auth_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_auth_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    is_admin,
    created_at,
    updated_at
  ) VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      ''
    ),
    NEW.raw_user_meta_data ->> 'avatar_url',
    false,
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, email_verified)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email_confirmed_at IS NOT NULL
  );
  RETURN NEW;
END;
$$;


--
-- Name: handle_user_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_user_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
  UPDATE public.profiles 
  SET 
    email = NEW.email,
    updated_at = NOW()
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;


--
-- Name: increment_store_usage(uuid, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.increment_store_usage(p_store_id uuid, p_bytes bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.store_usage_daily (store_id, day, page_views, est_bytes)
  VALUES (p_store_id, CURRENT_DATE, 1, GREATEST(0, COALESCE(p_bytes, 0)))
  ON CONFLICT (store_id, day)
  DO UPDATE SET
    page_views = public.store_usage_daily.page_views + 1,
    est_bytes = public.store_usage_daily.est_bytes + GREATEST(0, COALESCE(p_bytes, 0));
END;
$$;


--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql SECURITY DEFINER
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_admin = true
  );
$$;


--
-- Name: is_store_publicly_accessible(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_store_publicly_accessible(p_store_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
  );
$$;


--
-- Name: list_active_admin_plan_overrides(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_active_admin_plan_overrides() RETURNS TABLE(user_id uuid, plan_slug text, expires_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT latest.user_id, latest.plan_slug, latest.expires_at
  FROM (
    SELECT DISTINCT ON (a.user_id) a.user_id, a.action, a.plan_slug, a.expires_at
    FROM public.admin_plan_override_audit a
    ORDER BY a.user_id, a.id DESC
  ) AS latest
  WHERE latest.action = 'set' AND latest.expires_at > now();
$$;


--
-- Name: normalize_entitlement_plan(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.normalize_entitlement_plan(p_plan text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  SELECT CASE cleaned
    WHEN 'launch' THEN 'launch-store'
    WHEN 'launch-store-free-plan' THEN 'launch-store'
    WHEN 'starter' THEN 'starter-store'
    WHEN 'entry-online-store' THEN 'starter-store'
    WHEN 'growth' THEN 'growth-store'
    WHEN 'growth-website' THEN 'growth-site'
    WHEN 'entry-website' THEN 'basic-site'
    WHEN 'premium' THEN 'premium-store'
    WHEN 'maintain' THEN 'maintain-store'
    WHEN 'maintenance' THEN 'maintain-store'
    WHEN 'maintenance-store' THEN 'maintain-store'
    WHEN 'maintain-store-maintenance-plan' THEN 'maintain-store'
    WHEN 'pro' THEN 'pro-store'
    WHEN 'custom' THEN 'custom-store'
    WHEN 'starter-free-trial' THEN 'starter-site'
    WHEN 'starter-site-free-plan' THEN 'starter-site'
    WHEN 'maintenance-site' THEN 'maintain-site'
    WHEN 'maintain-site-maintenance-plan' THEN 'maintain-site'
    ELSE NULLIF(cleaned, '')
  END
  FROM (
    SELECT trim(
      both '-' from regexp_replace(
        replace(lower(coalesce(p_plan, '')), 'premuim', 'premium'),
        '[^a-z0-9]+',
        '-',
        'g'
      )
    ) AS cleaned
  ) AS normalized;
$$;


--
-- Name: protect_profile_privileges(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_profile_privileges() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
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


--
-- Name: protect_stores_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_stores_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE v_is_admin boolean := false;
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) INTO v_is_admin;
    IF v_is_admin THEN RETURN NEW; END IF;
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Cannot modify protected store column: owner_id'; END IF;
  IF NEW.subdomain IS DISTINCT FROM OLD.subdomain THEN RAISE EXCEPTION 'Cannot modify protected store column: subdomain'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN RAISE EXCEPTION 'Cannot modify protected store column: status'; END IF;
  IF NEW.is_disabled IS DISTINCT FROM OLD.is_disabled THEN RAISE EXCEPTION 'Cannot modify protected store column: is_disabled'; END IF;
  IF NEW.public_status IS DISTINCT FROM OLD.public_status THEN RAISE EXCEPTION 'Cannot modify protected store column: public_status'; END IF;
  IF NEW.billing_status IS DISTINCT FROM OLD.billing_status THEN RAISE EXCEPTION 'Cannot modify protected store column: billing_status'; END IF;
  IF NEW.grace_ends_at IS DISTINCT FROM OLD.grace_ends_at THEN RAISE EXCEPTION 'Cannot modify protected store column: grace_ends_at'; END IF;
  IF NEW.suspended_at IS DISTINCT FROM OLD.suspended_at THEN RAISE EXCEPTION 'Cannot modify protected store column: suspended_at'; END IF;
  IF NEW.disabled_reason IS DISTINCT FROM OLD.disabled_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: disabled_reason'; END IF;
  IF NEW.disabled_note_private IS DISTINCT FROM OLD.disabled_note_private THEN RAISE EXCEPTION 'Cannot modify protected store column: disabled_note_private'; END IF;
  IF NEW.disabled_at IS DISTINCT FROM OLD.disabled_at THEN RAISE EXCEPTION 'Cannot modify protected store column: disabled_at'; END IF;
  IF NEW.disabled_by IS DISTINCT FROM OLD.disabled_by THEN RAISE EXCEPTION 'Cannot modify protected store column: disabled_by'; END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name THEN RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name'; END IF;
  IF NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at THEN RAISE EXCEPTION 'Cannot modify protected store column: trial_ends_at'; END IF;
  IF NEW.stripe_account_id IS DISTINCT FROM OLD.stripe_account_id THEN RAISE EXCEPTION 'Cannot modify protected store column: stripe_account_id'; END IF;
  IF NEW.stripe_connected IS DISTINCT FROM OLD.stripe_connected THEN RAISE EXCEPTION 'Cannot modify protected store column: stripe_connected'; END IF;
  IF NEW.stripe_profile_billing_disabled IS DISTINCT FROM OLD.stripe_profile_billing_disabled THEN RAISE EXCEPTION 'Cannot modify protected store column: stripe_profile_billing_disabled'; END IF;
  IF NEW.custom_domain IS DISTINCT FROM OLD.custom_domain THEN RAISE EXCEPTION 'Cannot modify protected store column: custom_domain'; END IF;
  IF NEW.domain_verified IS DISTINCT FROM OLD.domain_verified THEN RAISE EXCEPTION 'Cannot modify protected store column: domain_verified'; END IF;
  IF NEW.custom_storefront_url IS DISTINCT FROM OLD.custom_storefront_url THEN RAISE EXCEPTION 'Cannot modify protected store column: custom_storefront_url'; END IF;
  IF NEW.pause_reason IS DISTINCT FROM OLD.pause_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: pause_reason'; END IF;
  IF NEW.pause_note_private IS DISTINCT FROM OLD.pause_note_private THEN RAISE EXCEPTION 'Cannot modify protected store column: pause_note_private'; END IF;
  IF NEW.public_notice_copy IS DISTINCT FROM OLD.public_notice_copy THEN RAISE EXCEPTION 'Cannot modify protected store column: public_notice_copy'; END IF;
  IF NEW.paused_at IS DISTINCT FROM OLD.paused_at THEN RAISE EXCEPTION 'Cannot modify protected store column: paused_at'; END IF;
  IF NEW.paused_by IS DISTINCT FROM OLD.paused_by THEN RAISE EXCEPTION 'Cannot modify protected store column: paused_by'; END IF;
  IF NEW.scheduled_resume_at IS DISTINCT FROM OLD.scheduled_resume_at THEN RAISE EXCEPTION 'Cannot modify protected store column: scheduled_resume_at'; END IF;
  IF NEW.trashed_at IS DISTINCT FROM OLD.trashed_at THEN RAISE EXCEPTION 'Cannot modify protected store column: trashed_at'; END IF;
  IF NEW.trashed_by IS DISTINCT FROM OLD.trashed_by THEN RAISE EXCEPTION 'Cannot modify protected store column: trashed_by'; END IF;
  IF NEW.purge_after IS DISTINCT FROM OLD.purge_after THEN RAISE EXCEPTION 'Cannot modify protected store column: purge_after'; END IF;
  IF NEW.deleted_snapshot IS DISTINCT FROM OLD.deleted_snapshot THEN RAISE EXCEPTION 'Cannot modify protected store column: deleted_snapshot'; END IF;
  IF NEW.launched_at IS DISTINCT FROM OLD.launched_at THEN RAISE EXCEPTION 'Cannot modify protected store column: launched_at'; END IF;
  IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN RAISE EXCEPTION 'Cannot modify protected store column: published_at'; END IF;
  RETURN NEW;
END;
$$;


--
-- Name: protect_stores_hosted_site(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_stores_hosted_site() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.hosted_vercel_project_id := NULL; NEW.hosted_site_paused_at := NULL; RETURN NEW; END IF;
  IF NEW.hosted_vercel_project_id IS DISTINCT FROM OLD.hosted_vercel_project_id THEN RAISE EXCEPTION 'Cannot modify protected store column: hosted_vercel_project_id'; END IF;
  IF NEW.hosted_site_paused_at IS DISTINCT FROM OLD.hosted_site_paused_at THEN RAISE EXCEPTION 'Cannot modify protected store column: hosted_site_paused_at'; END IF;
  RETURN NEW;
END $$;


--
-- Name: protect_stores_insert(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_stores_insert() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN RETURN NEW; END IF;
  NEW.custom_domain := NULL; NEW.domain_verified := false; NEW.custom_storefront_url := NULL;
  NEW.stripe_account_id := NULL; NEW.stripe_connected := false; NEW.is_disabled := false;
  NEW.public_status := 'active'; NEW.billing_status := 'active'; NEW.suspended_at := NULL;
  NEW.disabled_reason := NULL; NEW.disabled_note_private := NULL; NEW.disabled_at := NULL; NEW.disabled_by := NULL;
  NEW.deleted_snapshot := NULL;
  NEW.trashed_at := NULL; NEW.trashed_by := NULL; NEW.purge_after := NULL;
  NEW.paused_at := NULL; NEW.paused_by := NULL; NEW.pause_reason := NULL; NEW.pause_note_private := NULL;
  RETURN NEW;
END
$$;


--
-- Name: protect_stripe_billing_timestamps(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_stripe_billing_timestamps() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
                                                                                                                                                                                                                                                                                                    BEGIN
                                                                                                                                                                                                                                                                                                      IF current_user IN ('anon', 'authenticated') AND (
                                                                                                                                                                                                                                                                                                          NEW.subscription_current_period_end IS DISTINCT FROM OLD.subscription_current_period_end OR
                                                                                                                                                                                                                                                                                                              NEW.stripe_billing_checked_at IS DISTINCT FROM OLD.stripe_billing_checked_at OR
                                                                                                                                                                                                                                                                                                                  NEW.stripe_subscription_created_at IS DISTINCT FROM OLD.stripe_subscription_created_at OR
                                                                                                                                                                                                                                                                                                                      NEW.launch_store_payment_date IS DISTINCT FROM OLD.launch_store_payment_date OR
                                                                                                                                                                                                                                                                                                                          NEW.starter_site_payment_date IS DISTINCT FROM OLD.starter_site_payment_date
                                                                                                                                                                                                                                                                                                                            ) THEN RAISE EXCEPTION 'Stripe billing dates are server-managed' USING ERRCODE = '42501'; END IF;
                                                                                                                                                                                                                                                                                                                              RETURN NEW;
                                                                                                                                                                                                                                                                                                                              END;
                                                                                                                                                                                                                                                                                                                              $$;


--
-- Name: record_admin_plan_override(uuid, uuid, text, text, timestamp with time zone, text, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_admin_plan_override(p_user_id uuid, p_actor_id uuid, p_action text, p_plan_slug text, p_expires_at timestamp with time zone, p_reason text, p_expected_id bigint) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  previous public.admin_plan_override_audit%ROWTYPE;
  audit_id bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_actor_id AND is_admin IS TRUE) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO previous FROM public.admin_plan_override_audit
    WHERE user_id = p_user_id ORDER BY id DESC LIMIT 1;

  IF previous.id IS DISTINCT FROM p_expected_id THEN
    RAISE EXCEPTION 'This override changed. Reopen the drawer and try again.' USING ERRCODE = '40001';
  END IF;

  IF p_action = 'revoke' THEN
    IF previous.id IS NULL OR previous.action <> 'set' OR previous.expires_at <= now() THEN
      RAISE EXCEPTION 'There is no active override to revoke' USING ERRCODE = '40001';
    END IF;
    p_plan_slug := previous.plan_slug;
    p_expires_at := previous.expires_at;
  ELSIF p_action IS DISTINCT FROM 'set' OR p_expires_at IS NULL OR p_expires_at <= now() THEN
    RAISE EXCEPTION 'Choose an expiry in the future' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.admin_plan_override_audit (user_id, actor_id, action, plan_slug, expires_at, reason)
    VALUES (p_user_id, p_actor_id, p_action, p_plan_slug, p_expires_at, p_reason)
    RETURNING id INTO audit_id;
  RETURN audit_id;
END;
$$;


--
-- Name: resolve_store_gate(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_store_gate(p_host text) RETURNS TABLE(store_id uuid, subdomain text, effective_state text, public_notice_copy text, name text, logo_url text, primary_domain text, storefront_password_version integer, custom_storefront_url text, hosted_site_paused_at timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_host text;
  v_sub text;
BEGIN
  v_host := lower(trim(trailing '.' from split_part(coalesce(p_host, ''), ':', 1)));
  IF v_host = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.id AS store_id,
    s.subdomain,
    public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
    CASE
      WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
      ELSE NULL
    END AS public_notice_copy,
    s.name,
    s.logo_url,
    COALESCE(
      (
        SELECT pd.domain
        FROM public.store_domains pd
        WHERE pd.store_id = s.id
          AND pd.is_primary = true
          AND pd.verification_status = 'verified'
        LIMIT 1
      ),
      NULL
    ) AS primary_domain,
    s.storefront_password_version,
    s.custom_storefront_url,
    s.hosted_site_paused_at
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  IF v_host LIKE '%.pixeocommerce.com' OR v_host LIKE '%.localhost' OR v_host LIKE '%.local' THEN
    v_sub := split_part(v_host, '.', 1);
    IF v_sub <> '' AND v_sub NOT IN ('www', 'admin', 'dashboard', 'api', 'app') THEN
      RETURN QUERY
      SELECT
        s.id AS store_id,
        s.subdomain,
        public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
        CASE
          WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
          ELSE NULL
        END AS public_notice_copy,
        s.name,
        s.logo_url,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain,
        s.storefront_password_version,
        s.custom_storefront_url,
        s.hosted_site_paused_at
      FROM public.stores s
      WHERE s.subdomain = v_sub
      LIMIT 1;
    END IF;
  END IF;
END;
$$;


--
-- Name: resolve_store_host(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_store_host(p_host text) RETURNS TABLE(store_id uuid, subdomain text, public_status text, primary_domain text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_host text;
  v_sub text;
BEGIN
  v_host := lower(trim(trailing '.' from split_part(coalesce(p_host, ''), ':', 1)));
  IF v_host = '' THEN
    RETURN;
  END IF;

  -- 1. Verified custom domain match
  RETURN QUERY
  SELECT
    s.id AS store_id,
    s.subdomain,
    s.public_status,
    COALESCE(
      (
        SELECT pd.domain
        FROM public.store_domains pd
        WHERE pd.store_id = s.id
          AND pd.is_primary = true
          AND pd.verification_status = 'verified'
        LIMIT 1
      ),
      NULL
    ) AS primary_domain
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
    AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- 2. Subdomain match (*.pixeocommerce.com, *.localhost, *.local)
  IF v_host LIKE '%.pixeocommerce.com' OR v_host LIKE '%.localhost' OR v_host LIKE '%.local' THEN
    v_sub := split_part(v_host, '.', 1);
    IF v_sub <> '' AND v_sub NOT IN ('www', 'admin', 'dashboard', 'api', 'app') THEN
      RETURN QUERY
      SELECT
        s.id AS store_id,
        s.subdomain,
        s.public_status,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain
      FROM public.stores s
      WHERE s.subdomain = v_sub
        AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
      LIMIT 1;
    END IF;
  END IF;
END;
$$;


--
-- Name: store_effective_state(text, text, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text DEFAULT 'public'::text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT CASE
    WHEN p_public_status = 'trashed' THEN 'trashed'
    WHEN p_billing_status = 'suspended' THEN 'suspended_unpaid'
    WHEN p_is_disabled = true THEN 'disabled'
    WHEN p_public_status = 'paused_full' THEN 'paused_full'
    WHEN p_access_mode = 'password' THEN 'password_locked'
    WHEN p_public_status = 'paused_checkout' THEN 'paused_checkout'
    ELSE 'active'
  END;
$$;


--
-- Name: store_image_path_owned_by_me(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_image_path_owned_by_me(object_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id::text = split_part(COALESCE(object_name, ''), '/', 1)
      AND s.owner_id = auth.uid()
  );
$$;


--
-- Name: sync_profile_stripe_billing(text, timestamp with time zone, text, timestamp with time zone, text, timestamp with time zone, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_profile_stripe_billing(p_subscription_id text, p_checked_at timestamp with time zone, p_status text, p_period_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_customer_id text DEFAULT NULL::text, p_subscription_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_user_id uuid DEFAULT NULL::uuid, p_plan text DEFAULT NULL::text, p_frequency text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
                                                                                                                DECLARE
                                                                                                                  target public.profiles%ROWTYPE;
                                                                                                                  BEGIN
                                                                                                                    IF p_user_id IS NULL THEN
                                                                                                                        SELECT * INTO target FROM public.profiles WHERE stripe_subscription_id = p_subscription_id FOR UPDATE;
                                                                                                                          ELSE
                                                                                                                              SELECT * INTO target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
                                                                                                                                END IF;

                                                                                                                                  IF target.id IS NULL OR target.stripe_billing_checked_at > p_checked_at THEN RETURN NULL; END IF;

                                                                                                                                    IF target.stripe_subscription_id IS DISTINCT FROM p_subscription_id THEN
                                                                                                                                        IF p_user_id IS NULL THEN RETURN NULL; END IF;
                                                                                                                                            IF target.stripe_subscription_id IS NOT NULL AND (
                                                                                                                                                  p_status NOT IN ('active', 'trialing') OR
                                                                                                                                                        (target.stripe_subscription_created_at IS NOT NULL AND
                                                                                                                                                                p_subscription_created_at <= target.stripe_subscription_created_at)
                                                                                                                                                                    ) THEN RETURN NULL; END IF;
                                                                                                                                                                      END IF;

                                                                                                                                                                        UPDATE public.profiles SET
                                                                                                                                                                            stripe_subscription_id = p_subscription_id,
                                                                                                                                                                                stripe_customer_id = COALESCE(p_customer_id, stripe_customer_id),
                                                                                                                                                                                    subscription_status = p_status,
                                                                                                                                                                                        subscription_current_period_end = COALESCE(p_period_end,
                                                                                                                                                                                              CASE WHEN p_subscription_created_at IS NULL AND stripe_subscription_id = p_subscription_id
                                                                                                                                                                                                      THEN subscription_current_period_end END),
                                                                                                                                                                                                          subscription_plan = COALESCE(p_plan, subscription_plan),
                                                                                                                                                                                                              subscription_frequency = COALESCE(p_frequency, subscription_frequency),
                                                                                                                                                                                                                  stripe_billing_checked_at = p_checked_at,
                                                                                                                                                                                                                      stripe_subscription_created_at = COALESCE(p_subscription_created_at, stripe_subscription_created_at)
                                                                                                                                                                                                                        WHERE id = target.id;

                                                                                                                                                                                                                          IF public.get_effective_access_plan(target.id) IS NULL THEN
                                                                                                                                                                                                                              UPDATE public.stores SET is_disabled = true, stripe_profile_billing_disabled = true
                                                                                                                                                                                                                                    WHERE owner_id = target.id AND NOT is_disabled
                                                                                                                                                                                                                                            AND public_status IN ('active', 'paused_checkout');
                                                                                                                                                                                                                                                UPDATE public.vision_forms SET is_disabled = true, stripe_profile_billing_disabled = true
                                                                                                                                                                                                                                                      WHERE user_id = target.id AND is_launched AND NOT COALESCE(is_disabled, false);
                                                                                                                                                                                                                                                        ELSE
                                                                                                                                                                                                                                                            UPDATE public.stores SET is_disabled = false, stripe_profile_billing_disabled = false
                                                                                                                                                                                                                                                                  WHERE owner_id = target.id AND stripe_profile_billing_disabled
                                                                                                                                                                                                                                                                          AND public_status IN ('active', 'paused_checkout')
                                                                                                                                                                                                                                                                                  AND COALESCE(billing_status, 'active') NOT IN ('suspended', 'canceled');
                                                                                                                                                                                                                                                                                      UPDATE public.vision_forms SET is_disabled = false, stripe_profile_billing_disabled = false
                                                                                                                                                                                                                                                                                            WHERE user_id = target.id AND stripe_profile_billing_disabled;
                                                                                                                                                                                                                                                                                              END IF;
                                                                                                                                                                                                                                                                                                RETURN target.id;
                                                                                                                                                                                                                                                                                                END;
                                                                                                                                                                                                                                                                                                $$;


--
-- Name: update_parent_name(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_parent_name() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT name INTO NEW.parent_name FROM categories WHERE id = NEW.parent_id;
  ELSE
    NEW.parent_name = NULL;
  END IF;
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;


--
-- Name: update_store_domains_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_store_domains_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: update_store_onboarding_tasks_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_store_onboarding_tasks_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: update_store_pages_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_store_pages_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: update_store_theme_configs_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_store_theme_configs_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: addon_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.addon_purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    store_id uuid,
    addon_slug text NOT NULL,
    stripe_session_id text NOT NULL,
    stripe_price_id text,
    amount_pence integer NOT NULL,
    source text NOT NULL,
    status text DEFAULT 'paid'::text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT addon_purchases_source_check CHECK ((source = ANY (ARRAY['checkout'::text, 'buy_extras'::text, 'included_annual'::text]))),
    CONSTRAINT addon_purchases_status_check CHECK ((status = ANY (ARRAY['paid'::text, 'awaiting_details'::text, 'in_progress'::text, 'delivered'::text, 'refunded'::text])))
);


--
-- Name: admin_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    actor_id uuid NOT NULL,
    site_id uuid NOT NULL,
    action text NOT NULL,
    reason text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    outcome text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admin_audit_logs_outcome_check CHECK ((outcome = ANY (ARRAY['success'::text, 'failed'::text, 'partial'::text])))
);


--
-- Name: admin_plan_override_audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_plan_override_audit (
    id bigint NOT NULL,
    user_id uuid NOT NULL,
    actor_id uuid NOT NULL,
    action text NOT NULL,
    plan_slug text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admin_plan_override_audit_action_check CHECK ((action = ANY (ARRAY['set'::text, 'revoke'::text]))),
    CONSTRAINT admin_plan_override_audit_plan_slug_check CHECK ((plan_slug = ANY (ARRAY['launch-store'::text, 'starter-store'::text, 'premium-store'::text, 'maintain-store'::text, 'pro-store'::text, 'custom-store'::text, 'starter-site'::text, 'maintain-site'::text, 'pro-site'::text, 'custom-site'::text]))),
    CONSTRAINT admin_plan_override_audit_reason_check CHECK (((char_length(btrim(reason)) >= 1) AND (char_length(btrim(reason)) <= 1000)))
);


--
-- Name: admin_plan_override_audit_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.admin_plan_override_audit ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.admin_plan_override_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: admin_thread_flags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_thread_flags (
    vision_form_id uuid NOT NULL,
    is_urgent boolean DEFAULT false NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    description text,
    parent_id uuid,
    parent_name text,
    product_count integer DEFAULT 0,
    active boolean DEFAULT true,
    sort_order integer DEFAULT 1,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    image_url text
);


--
-- Name: contact_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contact_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    email text NOT NULL,
    company text,
    subject text NOT NULL,
    message text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    viewed boolean DEFAULT false NOT NULL,
    store_id uuid
);


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid NOT NULL,
    type text NOT NULL,
    firstname text NOT NULL,
    lastname text NOT NULL,
    company text,
    address1 text NOT NULL,
    address2 text,
    city text NOT NULL,
    state text NOT NULL,
    postalcode text NOT NULL,
    country text DEFAULT 'GB'::text NOT NULL,
    phone text,
    isdefault boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT customer_addresses_type_check CHECK ((type = ANY (ARRAY['shipping'::text, 'billing'::text])))
);


--
-- Name: customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid,
    email text NOT NULL,
    name text,
    phone text,
    address jsonb,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    last_login timestamp with time zone,
    managed_addresses jsonb
);


--
-- Name: COLUMN customers.managed_addresses; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.customers.managed_addresses IS 'Array of customer-managed addresses for address management functionality';


--
-- Name: discounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.discounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid,
    code text NOT NULL,
    description text,
    percentage numeric(5,2),
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    expires_at timestamp without time zone,
    amount numeric(10,2),
    free_shipping boolean DEFAULT false,
    stripe_coupon_id text,
    currency text DEFAULT 'gbp'::text,
    usage_limit integer,
    type text DEFAULT 'percentage'::text,
    value numeric DEFAULT 0,
    min_order_amount numeric DEFAULT 0,
    max_uses integer,
    uses_count integer DEFAULT 0,
    starts_at timestamp with time zone,
    CONSTRAINT discounts_type_check CHECK ((type = ANY (ARRAY['percentage'::text, 'fixed'::text])))
);


--
-- Name: COLUMN discounts.stripe_coupon_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.discounts.stripe_coupon_id IS 'Stripe Coupon ID for automatic discount application';


--
-- Name: headless_template_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.headless_template_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_id uuid,
    theme_code text NOT NULL,
    version text NOT NULL,
    package_hash text NOT NULL,
    source_type text DEFAULT 'zip_upload'::text NOT NULL,
    package_manifest jsonb DEFAULT '{}'::jsonb NOT NULL,
    schema_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    blueprint_json jsonb,
    bundle_url text,
    style_url text,
    preview_url text,
    status text DEFAULT 'draft'::text NOT NULL,
    uploaded_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: headless_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.headless_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    description text,
    thumbnail_url text,
    preview_url text,
    theme_code text NOT NULL,
    category text,
    config jsonb DEFAULT '{}'::jsonb,
    config_schema jsonb DEFAULT '{}'::jsonb,
    documentation_url text,
    required_plans text[] DEFAULT '{}'::text[],
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    version text DEFAULT '1.0.0'::text,
    repository_url text,
    is_system boolean DEFAULT false,
    bundle_url text,
    style_url text,
    current_version_id uuid,
    package_status text DEFAULT 'manual'::text,
    source_type text DEFAULT 'manual'::text,
    package_manifest jsonb DEFAULT '{}'::jsonb,
    blueprint jsonb
);


--
-- Name: kit_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kit_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    one_time_purchase_id uuid,
    user_id uuid,
    plan_name text NOT NULL,
    file_name text NOT NULL,
    file_url text NOT NULL,
    file_size integer,
    uploaded_at timestamp with time zone DEFAULT now(),
    uploaded_by text DEFAULT 'admin'::text
);


--
-- Name: TABLE kit_files; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.kit_files IS 'Stores kit files uploaded by admins for one-time purchases';


--
-- Name: COLUMN kit_files.uploaded_by; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.kit_files.uploaded_by IS 'Tracks who uploaded the file (admin, system, etc.)';


--
-- Name: magic_link_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.magic_link_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid NOT NULL,
    token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: one_time_purchases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.one_time_purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    plan_name text NOT NULL,
    price_id text,
    amount numeric,
    purchased_at timestamp with time zone DEFAULT now(),
    stripe_checkout_session_id text
);


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid,
    product_id uuid,
    quantity integer NOT NULL,
    price numeric(10,2) DEFAULT 0 NOT NULL,
    unit_price numeric(10,2),
    total_price numeric(10,2),
    variant_selections jsonb,
    created_at timestamp with time zone DEFAULT now(),
    variant_id uuid
);


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid,
    customer_id uuid,
    status text DEFAULT 'pending'::text,
    total numeric(10,2) NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    stripe_session_id text,
    products jsonb,
    address jsonb,
    fulfillment_status text DEFAULT 'unfulfilled'::text,
    tracking_number text,
    tracking_url text,
    shipping_carrier text,
    fulfilled_at timestamp with time zone,
    delivered_at timestamp with time zone,
    fulfillment_notes text,
    refund_status text,
    refunded_amount numeric,
    refunded_at timestamp with time zone,
    stripe_payment_intent_id text,
    currency text DEFAULT 'GBP'::text,
    subtotal numeric(10,2),
    tax numeric(10,2) DEFAULT 0,
    shipping_cost numeric(10,2) DEFAULT 0,
    discount_amount numeric(10,2) DEFAULT 0,
    updated_at timestamp with time zone DEFAULT now(),
    store_snapshot jsonb,
    site_deleted_at timestamp with time zone,
    status_token text DEFAULT encode(extensions.gen_random_bytes(24), 'hex'::text) NOT NULL,
    payment_status text DEFAULT 'pending'::text NOT NULL,
    cancelled_at timestamp with time zone,
    cancel_reason text
);


--
-- Name: COLUMN orders.address; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.orders.address IS 'Order-specific address snapshot used for this particular order';


--
-- Name: plan_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plan_limits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    plan_name text NOT NULL,
    max_products integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plans (
    slug text NOT NULL,
    track text NOT NULL,
    display_name text NOT NULL,
    stripe_price_id_monthly text,
    stripe_price_id_yearly text,
    stripe_price_id_onetime text,
    max_products integer,
    max_pages integer,
    max_storage_mb integer,
    allowed_template_tiers text[] DEFAULT ARRAY['starter'::text] NOT NULL,
    custom_domain_allowed boolean DEFAULT false NOT NULL,
    stripe_connect_allowed boolean DEFAULT false NOT NULL,
    grace_period_days integer DEFAULT 90 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plans_track_check CHECK ((track = ANY (ARRAY['store'::text, 'site'::text, 'bundle'::text])))
);


--
-- Name: product_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    category_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: product_option_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_option_groups (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    name text NOT NULL,
    "position" integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);


--
-- Name: product_option_values; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_option_values (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    option_group_id uuid NOT NULL,
    value text NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);


--
-- Name: product_variant_options; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variant_options (
    variant_id uuid NOT NULL,
    option_value_id uuid NOT NULL
);


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    id uuid DEFAULT extensions.uuid_generate_v4() NOT NULL,
    product_id uuid NOT NULL,
    sku text,
    price numeric(12,2),
    stock integer DEFAULT 0,
    image_url text,
    active boolean DEFAULT true,
    is_default boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    compare_at_price numeric(12,2)
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid,
    name text NOT NULL,
    description text,
    price numeric(10,2) NOT NULL,
    image_url text,
    stock integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    colors text[],
    sizes text[],
    stripe_product_id text,
    stripe_price_id text,
    sku text,
    barcode text,
    brand text,
    condition text DEFAULT 'New'::text,
    weight numeric(10,2),
    dimensions jsonb,
    shipping_class text DEFAULT 'standard'::text,
    requires_shipping boolean DEFAULT true,
    featured boolean DEFAULT false,
    active boolean DEFAULT true,
    visibility text DEFAULT 'public'::text,
    meta_title text,
    meta_description text,
    tags text[],
    category text,
    variants jsonb DEFAULT '[]'::jsonb,
    image_urls text[] DEFAULT ARRAY[]::text[],
    category_id uuid,
    connected_stripe_product_id text,
    connected_stripe_price_id text,
    best_seller boolean DEFAULT false,
    new_arrival boolean DEFAULT false,
    connected_stripe_products jsonb,
    stripe_products jsonb,
    status text DEFAULT 'active'::text,
    compare_at_price numeric,
    custom_content jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT products_custom_content_size CHECK ((pg_column_size(custom_content) < 65536))
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    email text NOT NULL,
    full_name text NOT NULL,
    avatar_url text,
    email_verified boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    phone text,
    company text,
    bio text,
    stripe_customer_id text,
    stripe_subscription_id text,
    subscription_status text DEFAULT 'inactive'::text,
    subscription_plan text,
    subscription_frequency text,
    subscription_current_period_end timestamp with time zone,
    has_used_launch_store boolean DEFAULT false,
    has_used_starter_site boolean DEFAULT false,
    launch_store_payment_date timestamp with time zone,
    starter_site_payment_date timestamp with time zone,
    is_admin boolean DEFAULT false,
    stripe_billing_checked_at timestamp with time zone,
    stripe_subscription_created_at timestamp with time zone
);


--
-- Name: project_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    vision_form_id uuid,
    sender_role text,
    sender_id uuid,
    message text,
    created_at timestamp with time zone DEFAULT now(),
    is_read boolean DEFAULT false,
    store_id uuid,
    is_urgent boolean DEFAULT false NOT NULL,
    attachment_url text,
    CONSTRAINT project_notes_sender_role_check CHECK ((sender_role = ANY (ARRAY['admin'::text, 'customer'::text])))
);


--
-- Name: stores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stores (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid,
    name text NOT NULL,
    subdomain text NOT NULL,
    template_id uuid,
    branding jsonb,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    stripe_account_id text,
    is_disabled boolean DEFAULT false,
    description text,
    contact_email text,
    currency text DEFAULT 'GBP'::text,
    timezone text DEFAULT 'gmt'::text,
    language text DEFAULT 'en'::text,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    current_plan_name text,
    status text DEFAULT 'draft'::text,
    trial_ends_at timestamp with time zone,
    launched_at timestamp with time zone,
    published_at timestamp with time zone,
    template_source text,
    onboarding_completed boolean DEFAULT false,
    stripe_connected boolean DEFAULT false,
    social_links jsonb DEFAULT '{}'::jsonb,
    footer_headline text,
    footer_description text,
    logo_url text,
    custom_storefront_url text,
    custom_domain text,
    domain_verified boolean DEFAULT false NOT NULL,
    public_status text DEFAULT 'active'::text NOT NULL,
    billing_status text DEFAULT 'active'::text NOT NULL,
    grace_ends_at timestamp with time zone,
    pause_reason text,
    pause_note_private text,
    public_notice_copy text,
    paused_at timestamp with time zone,
    paused_by uuid,
    scheduled_resume_at timestamp with time zone,
    trashed_at timestamp with time zone,
    trashed_by uuid,
    purge_after timestamp with time zone,
    deleted_snapshot jsonb,
    stripe_profile_billing_disabled boolean DEFAULT false NOT NULL,
    disabled_reason text,
    disabled_note_private text,
    disabled_at timestamp with time zone,
    disabled_by uuid,
    suspended_at timestamp with time zone,
    hosted_vercel_project_id text,
    hosted_site_paused_at timestamp with time zone,
    access_mode text DEFAULT 'public'::text NOT NULL,
    storefront_password_version integer DEFAULT 0 NOT NULL,
    storefront_password_set_at timestamp with time zone,
    storefront_page jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT stores_access_mode_check CHECK ((access_mode = ANY (ARRAY['public'::text, 'password'::text]))),
    CONSTRAINT stores_billing_status_check CHECK ((billing_status = ANY (ARRAY['active'::text, 'grace'::text, 'past_due'::text, 'suspended'::text, 'canceled'::text]))),
    CONSTRAINT stores_disabled_reason_check CHECK (((disabled_reason IS NULL) OR (disabled_reason = ANY (ARRAY['admin'::text, 'policy'::text, 'fraud'::text, 'owner_request'::text, 'unpaid'::text])))),
    CONSTRAINT stores_pause_reason_check CHECK (((pause_reason IS NULL) OR (pause_reason = ANY (ARRAY['maintenance'::text, 'merchant_request'::text, 'payment_overdue'::text, 'other'::text])))),
    CONSTRAINT stores_public_status_check CHECK ((public_status = ANY (ARRAY['active'::text, 'paused_full'::text, 'paused_checkout'::text, 'trashed'::text])))
);


--
-- Name: COLUMN stores.social_links; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stores.social_links IS 'JSON object containing social media URLs (facebook, instagram, youtube, tiktok, x)';


--
-- Name: COLUMN stores.footer_headline; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stores.footer_headline IS 'Centered large headline for the store footer';


--
-- Name: COLUMN stores.footer_description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stores.footer_description IS 'Centered brand story or description for the store footer';


--
-- Name: COLUMN stores.logo_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stores.logo_url IS 'Public URL for store logo (upload or external image URL).';


--
-- Name: public_stores; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.public_stores AS
 SELECT id,
    name,
    subdomain,
    description,
    logo_url,
    currency,
    branding,
    social_links,
    footer_headline,
    footer_description,
    status,
    public_status,
    public_notice_copy,
    is_disabled,
    custom_storefront_url,
    stripe_connected
   FROM public.stores
  WHERE ((is_disabled = false) AND (public_status = ANY (ARRAY['active'::text, 'paused_checkout'::text])));


--
-- Name: shipping_methods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_methods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid,
    name text NOT NULL,
    description text,
    rate numeric(10,2) DEFAULT 0 NOT NULL,
    estimated_days text,
    active boolean DEFAULT true,
    sort_order integer DEFAULT 1,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    currency text DEFAULT 'gbp'::text
);


--
-- Name: site_purge_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.site_purge_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    site_id uuid NOT NULL,
    subdomain text NOT NULL,
    status text DEFAULT 'queued'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    steps_completed jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_at timestamp with time zone,
    CONSTRAINT site_purge_jobs_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'completed'::text, 'failed'::text])))
);


--
-- Name: store_access_secrets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_access_secrets (
    store_id uuid NOT NULL,
    password_hash text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_admin_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_admin_actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    admin_user_id uuid,
    action_type text NOT NULL,
    action_details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_billing_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_billing_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    plan_name text,
    billing_model text DEFAULT 'standard'::text NOT NULL,
    commission_percent numeric(5,2),
    auto_disable_on_failed_payment boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    billing_status text,
    subscription_plan text,
    subscription_status text DEFAULT 'active'::text,
    subscription_frequency text,
    subscription_current_period_end timestamp with time zone,
    stripe_subscription_id text,
    trial_end timestamp with time zone,
    CONSTRAINT store_billing_settings_billing_model_check CHECK ((billing_model = ANY (ARRAY['standard'::text, 'pixeowelcome'::text])))
);


--
-- Name: TABLE store_billing_settings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.store_billing_settings IS 'Stores subscription and billing settings for PixeoCommerce stores.';


--
-- Name: COLUMN store_billing_settings.plan_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_billing_settings.plan_name IS 'DEPRECATED: read stores.current_plan_name instead. Kept only for billing status and trial dates.';


--
-- Name: COLUMN store_billing_settings.subscription_plan; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_billing_settings.subscription_plan IS 'DEPRECATED: read stores.current_plan_name instead. Kept only for billing status and trial dates.';


--
-- Name: store_custom_content; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_custom_content (
    store_id uuid NOT NULL,
    schema_key text NOT NULL,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT store_custom_content_size CHECK ((pg_column_size(content) < 65536))
);


--
-- Name: store_domains; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_domains (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    domain text NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    verification_status text DEFAULT 'pending'::text NOT NULL,
    ssl_status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    requested_via text DEFAULT 'self'::text NOT NULL,
    vercel_verification jsonb,
    dns_records jsonb,
    last_checked_at timestamp with time zone,
    verified_at timestamp with time zone,
    last_error text,
    redirect_target text,
    CONSTRAINT chk_store_domains_domain_lowercase CHECK ((domain = lower(domain))),
    CONSTRAINT chk_store_domains_requested_via CHECK ((requested_via = ANY (ARRAY['self'::text, 'concierge'::text, 'admin'::text]))),
    CONSTRAINT chk_store_domains_ssl_status CHECK ((ssl_status = ANY (ARRAY['pending'::text, 'active'::text, 'failed'::text]))),
    CONSTRAINT chk_store_domains_verification_status CHECK ((verification_status = ANY (ARRAY['pending'::text, 'verifying'::text, 'verified'::text, 'failed'::text, 'removed'::text])))
);


--
-- Name: store_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    order_id uuid,
    customer_id uuid,
    source text NOT NULL,
    event_type text NOT NULL,
    event_status text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_onboarding_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_onboarding_tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    task_key text NOT NULL,
    title text NOT NULL,
    description text,
    is_completed boolean DEFAULT false NOT NULL,
    completed_at timestamp with time zone,
    assigned_to uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_pages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    title text NOT NULL,
    slug text NOT NULL,
    page_type public.page_type DEFAULT 'standard'::public.page_type NOT NULL,
    content_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    show_in_header boolean DEFAULT false NOT NULL,
    show_in_footer boolean DEFAULT false NOT NULL,
    nav_order integer DEFAULT 0 NOT NULL,
    footer_order integer DEFAULT 0 NOT NULL,
    seo_title text,
    seo_description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_store_pages_reserved_slug CHECK ((slug <> ALL (ARRAY['cart'::text, 'checkout'::text, 'product'::text, 'products'::text, 'collections'::text, 'account'::text, 'admin'::text, 'api'::text, 'login'::text, 'register'::text, 'search'::text, '_next'::text, 'favicon'::text, 'store'::text, 'dashboard'::text])))
);


--
-- Name: store_provisioning_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_provisioning_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    step text,
    error text,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    job_type text,
    payload jsonb DEFAULT '{}'::jsonb,
    result jsonb DEFAULT '{}'::jsonb,
    error_message text,
    attempts integer DEFAULT 0,
    started_at timestamp with time zone,
    completed_at timestamp with time zone
);


--
-- Name: store_status_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_status_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    status text NOT NULL,
    notes text,
    changed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_theme_configs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_theme_configs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    theme_code text DEFAULT 'starter'::text NOT NULL,
    theme_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    homepage_layout jsonb DEFAULT '[]'::jsonb NOT NULL,
    custom_css text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_usage_alerts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_usage_alerts (
    idempotency_key text NOT NULL,
    store_id uuid NOT NULL,
    metric text NOT NULL,
    month date NOT NULL,
    threshold integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: store_usage_credits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_usage_credits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    month date NOT NULL,
    extra_gb integer NOT NULL,
    source_addon_purchase_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_usage_credits_extra_gb_check CHECK ((extra_gb > 0))
);


--
-- Name: store_usage_daily; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_usage_daily (
    store_id uuid NOT NULL,
    day date NOT NULL,
    page_views integer DEFAULT 0 NOT NULL,
    est_bytes bigint DEFAULT 0 NOT NULL
);


--
-- Name: storefront_unlock_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.storefront_unlock_attempts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    ip_hash text NOT NULL,
    success boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stripe_webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stripe_webhook_events (
    event_id text NOT NULL,
    account_id text,
    event_type text NOT NULL,
    processed_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'processed'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT stripe_webhook_events_status_check CHECK ((status = ANY (ARRAY['processing'::text, 'processed'::text])))
);


--
-- Name: subscription_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subscription_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    email text NOT NULL,
    plan_name text,
    event_type text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    viewed boolean DEFAULT false NOT NULL,
    details text
);


--
-- Name: template_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.template_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL
);


--
-- Name: templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    category text,
    description text,
    image_url text,
    tags text[],
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
    preview_url text,
    image_urls text[],
    is_featured boolean DEFAULT false,
    category_id uuid,
    required_subscription_plans text[]
);


--
-- Name: COLUMN templates.required_subscription_plans; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.templates.required_subscription_plans IS 'Array of subscription plan IDs required to access this template. If empty or null, template is available to all users.';


--
-- Name: vision_forms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vision_forms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    brand_name text NOT NULL,
    website_category text NOT NULL,
    business_category text NOT NULL,
    business_description text NOT NULL,
    website_details text NOT NULL,
    brand_style text NOT NULL,
    logo_url text,
    inspiration_urls text[],
    social_links jsonb,
    created_at timestamp with time zone DEFAULT now(),
    order_id text,
    plan_name text,
    status text DEFAULT 'new'::text,
    assigned_to text,
    template_id uuid,
    template_name text,
    eta date,
    progress integer DEFAULT 0,
    is_published boolean DEFAULT false,
    internal_notes text,
    preview_image_url text,
    final_website_url text,
    is_launched boolean DEFAULT false,
    launched_at timestamp with time zone,
    subdomain text,
    is_disabled boolean DEFAULT false,
    stripe_profile_billing_disabled boolean DEFAULT false NOT NULL
);


--
-- Name: COLUMN vision_forms.preview_image_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.vision_forms.preview_image_url IS 'URL to the preview image of the website';


--
-- Name: COLUMN vision_forms.final_website_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.vision_forms.final_website_url IS 'URL to the final launched website';


--
-- Name: COLUMN vision_forms.is_launched; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.vision_forms.is_launched IS 'Whether the website has been launched';


--
-- Name: COLUMN vision_forms.launched_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.vision_forms.launched_at IS 'Timestamp when the website was launched';


--
-- Name: waiting_list; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.waiting_list (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    joined_at timestamp with time zone DEFAULT now()
);


--
-- Name: webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    stripe_event_id text NOT NULL,
    store_id uuid,
    event_type text NOT NULL,
    processed boolean DEFAULT false NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone
);


--
-- Name: addon_purchases addon_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.addon_purchases
    ADD CONSTRAINT addon_purchases_pkey PRIMARY KEY (id);


--
-- Name: addon_purchases addon_purchases_stripe_session_id_addon_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.addon_purchases
    ADD CONSTRAINT addon_purchases_stripe_session_id_addon_slug_key UNIQUE (stripe_session_id, addon_slug);


--
-- Name: admin_audit_logs admin_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: admin_plan_override_audit admin_plan_override_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_plan_override_audit
    ADD CONSTRAINT admin_plan_override_audit_pkey PRIMARY KEY (id);


--
-- Name: admin_thread_flags admin_thread_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_thread_flags
    ADD CONSTRAINT admin_thread_flags_pkey PRIMARY KEY (vision_form_id);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: categories categories_store_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_store_slug_unique UNIQUE (store_id, slug);


--
-- Name: contact_messages contact_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contact_messages
    ADD CONSTRAINT contact_messages_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: discounts discounts_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_code_key UNIQUE (code);


--
-- Name: discounts discounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_pkey PRIMARY KEY (id);


--
-- Name: headless_template_versions headless_template_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headless_template_versions
    ADD CONSTRAINT headless_template_versions_pkey PRIMARY KEY (id);


--
-- Name: headless_templates headless_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headless_templates
    ADD CONSTRAINT headless_templates_pkey PRIMARY KEY (id);


--
-- Name: kit_files kit_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kit_files
    ADD CONSTRAINT kit_files_pkey PRIMARY KEY (id);


--
-- Name: magic_link_tokens magic_link_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.magic_link_tokens
    ADD CONSTRAINT magic_link_tokens_pkey PRIMARY KEY (id);


--
-- Name: magic_link_tokens magic_link_tokens_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.magic_link_tokens
    ADD CONSTRAINT magic_link_tokens_token_key UNIQUE (token);


--
-- Name: one_time_purchases one_time_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_time_purchases
    ADD CONSTRAINT one_time_purchases_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: plan_limits plan_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plan_limits
    ADD CONSTRAINT plan_limits_pkey PRIMARY KEY (id);


--
-- Name: plan_limits plan_limits_plan_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plan_limits
    ADD CONSTRAINT plan_limits_plan_name_key UNIQUE (plan_name);


--
-- Name: plans plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (slug);


--
-- Name: product_categories product_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_pkey PRIMARY KEY (id);


--
-- Name: product_categories product_categories_product_id_category_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_product_id_category_id_key UNIQUE (product_id, category_id);


--
-- Name: product_option_groups product_option_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_groups
    ADD CONSTRAINT product_option_groups_pkey PRIMARY KEY (id);


--
-- Name: product_option_values product_option_values_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_values
    ADD CONSTRAINT product_option_values_pkey PRIMARY KEY (id);


--
-- Name: product_variant_options product_variant_options_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variant_options
    ADD CONSTRAINT product_variant_options_pkey PRIMARY KEY (variant_id, option_value_id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_email_key UNIQUE (email);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: project_notes project_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_notes
    ADD CONSTRAINT project_notes_pkey PRIMARY KEY (id);


--
-- Name: shipping_methods shipping_methods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_methods
    ADD CONSTRAINT shipping_methods_pkey PRIMARY KEY (id);


--
-- Name: site_purge_jobs site_purge_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.site_purge_jobs
    ADD CONSTRAINT site_purge_jobs_pkey PRIMARY KEY (id);


--
-- Name: store_access_secrets store_access_secrets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_access_secrets
    ADD CONSTRAINT store_access_secrets_pkey PRIMARY KEY (store_id);


--
-- Name: store_admin_actions store_admin_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_admin_actions
    ADD CONSTRAINT store_admin_actions_pkey PRIMARY KEY (id);


--
-- Name: store_billing_settings store_billing_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_billing_settings
    ADD CONSTRAINT store_billing_settings_pkey PRIMARY KEY (id);


--
-- Name: store_billing_settings store_billing_settings_store_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_billing_settings
    ADD CONSTRAINT store_billing_settings_store_id_key UNIQUE (store_id);


--
-- Name: store_custom_content store_custom_content_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_custom_content
    ADD CONSTRAINT store_custom_content_pkey PRIMARY KEY (store_id);


--
-- Name: store_domains store_domains_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_pkey PRIMARY KEY (id);


--
-- Name: store_events store_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_events
    ADD CONSTRAINT store_events_pkey PRIMARY KEY (id);


--
-- Name: store_onboarding_tasks store_onboarding_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_onboarding_tasks
    ADD CONSTRAINT store_onboarding_tasks_pkey PRIMARY KEY (id);


--
-- Name: store_onboarding_tasks store_onboarding_tasks_store_id_task_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_onboarding_tasks
    ADD CONSTRAINT store_onboarding_tasks_store_id_task_key_key UNIQUE (store_id, task_key);


--
-- Name: store_pages store_pages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_pages
    ADD CONSTRAINT store_pages_pkey PRIMARY KEY (id);


--
-- Name: store_pages store_pages_store_id_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_pages
    ADD CONSTRAINT store_pages_store_id_slug_key UNIQUE (store_id, slug);


--
-- Name: store_provisioning_jobs store_provisioning_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_provisioning_jobs
    ADD CONSTRAINT store_provisioning_jobs_pkey PRIMARY KEY (id);


--
-- Name: store_status_history store_status_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_status_history
    ADD CONSTRAINT store_status_history_pkey PRIMARY KEY (id);


--
-- Name: store_theme_configs store_theme_configs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_theme_configs
    ADD CONSTRAINT store_theme_configs_pkey PRIMARY KEY (id);


--
-- Name: store_theme_configs store_theme_configs_store_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_theme_configs
    ADD CONSTRAINT store_theme_configs_store_id_key UNIQUE (store_id);


--
-- Name: store_usage_alerts store_usage_alerts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_alerts
    ADD CONSTRAINT store_usage_alerts_pkey PRIMARY KEY (idempotency_key);


--
-- Name: store_usage_credits store_usage_credits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_credits
    ADD CONSTRAINT store_usage_credits_pkey PRIMARY KEY (id);


--
-- Name: store_usage_credits store_usage_credits_source_addon_purchase_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_credits
    ADD CONSTRAINT store_usage_credits_source_addon_purchase_id_key UNIQUE (source_addon_purchase_id);


--
-- Name: store_usage_daily store_usage_daily_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_daily
    ADD CONSTRAINT store_usage_daily_pkey PRIMARY KEY (store_id, day);


--
-- Name: storefront_unlock_attempts storefront_unlock_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.storefront_unlock_attempts
    ADD CONSTRAINT storefront_unlock_attempts_pkey PRIMARY KEY (id);


--
-- Name: stores stores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_pkey PRIMARY KEY (id);


--
-- Name: stores stores_subdomain_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_subdomain_key UNIQUE (subdomain);


--
-- Name: stripe_webhook_events stripe_webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stripe_webhook_events
    ADD CONSTRAINT stripe_webhook_events_pkey PRIMARY KEY (event_id);


--
-- Name: subscription_events subscription_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_events
    ADD CONSTRAINT subscription_events_pkey PRIMARY KEY (id);


--
-- Name: template_categories template_categories_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_categories
    ADD CONSTRAINT template_categories_name_key UNIQUE (name);


--
-- Name: template_categories template_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.template_categories
    ADD CONSTRAINT template_categories_pkey PRIMARY KEY (id);


--
-- Name: templates templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templates
    ADD CONSTRAINT templates_pkey PRIMARY KEY (id);


--
-- Name: orders unique_stripe_session_id; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT unique_stripe_session_id UNIQUE (stripe_session_id);


--
-- Name: vision_forms vision_forms_order_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vision_forms
    ADD CONSTRAINT vision_forms_order_id_key UNIQUE (order_id);


--
-- Name: vision_forms vision_forms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vision_forms
    ADD CONSTRAINT vision_forms_pkey PRIMARY KEY (id);


--
-- Name: waiting_list waiting_list_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_list
    ADD CONSTRAINT waiting_list_email_key UNIQUE (email);


--
-- Name: waiting_list waiting_list_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.waiting_list
    ADD CONSTRAINT waiting_list_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_pkey PRIMARY KEY (id);


--
-- Name: webhook_events webhook_events_stripe_event_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_stripe_event_id_key UNIQUE (stripe_event_id);


--
-- Name: addon_purchases_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX addon_purchases_user_idx ON public.addon_purchases USING btree (user_id, created_at DESC);


--
-- Name: admin_plan_override_user_history; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX admin_plan_override_user_history ON public.admin_plan_override_audit USING btree (user_id, id DESC);


--
-- Name: discounts_store_code_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX discounts_store_code_unique_idx ON public.discounts USING btree (store_id, lower(code));


--
-- Name: idx_categories_parent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_parent_id ON public.categories USING btree (parent_id);


--
-- Name: idx_categories_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_store_id ON public.categories USING btree (store_id);


--
-- Name: idx_contact_messages_store_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_contact_messages_store_created ON public.contact_messages USING btree (store_id, created_at DESC) WHERE (store_id IS NOT NULL);


--
-- Name: idx_customer_addresses_customer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customer_addresses_customer_id ON public.customer_addresses USING btree (customer_id);


--
-- Name: idx_customer_addresses_is_default; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customer_addresses_is_default ON public.customer_addresses USING btree (isdefault);


--
-- Name: idx_customer_addresses_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customer_addresses_type ON public.customer_addresses USING btree (type);


--
-- Name: idx_customers_managed_addresses; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customers_managed_addresses ON public.customers USING gin (managed_addresses);


--
-- Name: idx_discounts_stripe_coupon_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_discounts_stripe_coupon_id ON public.discounts USING btree (stripe_coupon_id);


--
-- Name: idx_headless_template_versions_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_headless_template_versions_hash ON public.headless_template_versions USING btree (package_hash);


--
-- Name: idx_headless_template_versions_unique_code_version; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_headless_template_versions_unique_code_version ON public.headless_template_versions USING btree (theme_code, version);


--
-- Name: idx_kit_files_one_time_purchase_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_kit_files_one_time_purchase_id ON public.kit_files USING btree (one_time_purchase_id);


--
-- Name: idx_kit_files_plan_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_kit_files_plan_name ON public.kit_files USING btree (plan_name);


--
-- Name: idx_kit_files_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_kit_files_user_id ON public.kit_files USING btree (user_id);


--
-- Name: idx_magic_link_tokens_customer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_magic_link_tokens_customer_id ON public.magic_link_tokens USING btree (customer_id);


--
-- Name: idx_magic_link_tokens_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_magic_link_tokens_expires_at ON public.magic_link_tokens USING btree (expires_at);


--
-- Name: idx_magic_link_tokens_token; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_magic_link_tokens_token ON public.magic_link_tokens USING btree (token);


--
-- Name: idx_one_time_purchases_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_one_time_purchases_user_id ON public.one_time_purchases USING btree (user_id);


--
-- Name: idx_orders_address; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_address ON public.orders USING gin (address);


--
-- Name: idx_orders_fulfillment_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_fulfillment_status ON public.orders USING btree (fulfillment_status);


--
-- Name: idx_orders_refund_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_refund_status ON public.orders USING btree (refund_status) WHERE (refund_status IS NOT NULL);


--
-- Name: idx_orders_status_token; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_orders_status_token ON public.orders USING btree (status_token);


--
-- Name: idx_orders_stripe_payment_intent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_stripe_payment_intent_id ON public.orders USING btree (stripe_payment_intent_id) WHERE (stripe_payment_intent_id IS NOT NULL);


--
-- Name: idx_products_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_active ON public.products USING btree (active);


--
-- Name: idx_products_category_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_category_id ON public.products USING btree (category_id);


--
-- Name: idx_products_connected_stripe_products; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_connected_stripe_products ON public.products USING gin (connected_stripe_products);


--
-- Name: idx_products_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_store_id ON public.products USING btree (store_id);


--
-- Name: idx_products_stripe_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_stripe_product_id ON public.products USING btree (stripe_product_id);


--
-- Name: idx_products_stripe_products; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_stripe_products ON public.products USING gin (stripe_products);


--
-- Name: idx_products_variants; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_variants ON public.products USING gin (variants);


--
-- Name: idx_profiles_one_time_payments; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_one_time_payments ON public.profiles USING btree (has_used_launch_store, has_used_starter_site);


--
-- Name: idx_profiles_stripe_customer_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_stripe_customer_id ON public.profiles USING btree (stripe_customer_id);


--
-- Name: idx_profiles_stripe_subscription_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_stripe_subscription_id ON public.profiles USING btree (stripe_subscription_id);


--
-- Name: idx_profiles_subscription_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_profiles_subscription_status ON public.profiles USING btree (subscription_status);


--
-- Name: idx_project_notes_is_read; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_notes_is_read ON public.project_notes USING btree (is_read);


--
-- Name: idx_project_notes_vision_form_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_notes_vision_form_id ON public.project_notes USING btree (vision_form_id);


--
-- Name: idx_shipping_methods_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_methods_active ON public.shipping_methods USING btree (active);


--
-- Name: idx_shipping_methods_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipping_methods_store_id ON public.shipping_methods USING btree (store_id);


--
-- Name: idx_store_admin_actions_admin_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_admin_actions_admin_user_id ON public.store_admin_actions USING btree (admin_user_id);


--
-- Name: idx_store_admin_actions_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_admin_actions_store_id ON public.store_admin_actions USING btree (store_id);


--
-- Name: idx_store_billing_settings_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_billing_settings_store_id ON public.store_billing_settings USING btree (store_id);


--
-- Name: idx_store_domains_lower_domain; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_store_domains_lower_domain ON public.store_domains USING btree (lower(domain));


--
-- Name: idx_store_domains_one_primary_per_store; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_store_domains_one_primary_per_store ON public.store_domains USING btree (store_id) WHERE (is_primary = true);


--
-- Name: idx_store_domains_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_domains_store_id ON public.store_domains USING btree (store_id);


--
-- Name: idx_store_events_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_created_at ON public.store_events USING btree (created_at DESC);


--
-- Name: idx_store_events_event_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_event_type ON public.store_events USING btree (event_type);


--
-- Name: idx_store_events_order_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_order_created ON public.store_events USING btree (order_id, created_at DESC) WHERE (order_id IS NOT NULL);


--
-- Name: idx_store_events_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_order_id ON public.store_events USING btree (order_id) WHERE (order_id IS NOT NULL);


--
-- Name: idx_store_events_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_store_id ON public.store_events USING btree (store_id);


--
-- Name: idx_store_events_store_type_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_events_store_type_created ON public.store_events USING btree (store_id, event_type, created_at DESC);


--
-- Name: idx_store_onboarding_tasks_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_onboarding_tasks_store_id ON public.store_onboarding_tasks USING btree (store_id);


--
-- Name: idx_store_pages_footer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_pages_footer ON public.store_pages USING btree (store_id, show_in_footer) WHERE (show_in_footer = true);


--
-- Name: idx_store_pages_header; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_pages_header ON public.store_pages USING btree (store_id, show_in_header) WHERE (show_in_header = true);


--
-- Name: idx_store_pages_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_pages_slug ON public.store_pages USING btree (store_id, slug);


--
-- Name: idx_store_pages_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_pages_store_id ON public.store_pages USING btree (store_id);


--
-- Name: idx_store_provisioning_jobs_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_provisioning_jobs_status ON public.store_provisioning_jobs USING btree (status);


--
-- Name: idx_store_provisioning_jobs_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_provisioning_jobs_store_id ON public.store_provisioning_jobs USING btree (store_id);


--
-- Name: idx_store_status_history_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_status_history_created_at ON public.store_status_history USING btree (created_at DESC);


--
-- Name: idx_store_status_history_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_status_history_store_id ON public.store_status_history USING btree (store_id);


--
-- Name: idx_store_theme_configs_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_theme_configs_store_id ON public.store_theme_configs USING btree (store_id);


--
-- Name: idx_stores_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stores_status ON public.stores USING btree (status);


--
-- Name: idx_stores_subdomain_lookup; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stores_subdomain_lookup ON public.stores USING btree (subdomain) WHERE ((subdomain IS NOT NULL) AND (is_disabled = false));


--
-- Name: idx_stores_subdomain_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_stores_subdomain_unique ON public.stores USING btree (subdomain) WHERE (subdomain IS NOT NULL);


--
-- Name: idx_stores_trial_ends_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stores_trial_ends_at ON public.stores USING btree (trial_ends_at);


--
-- Name: idx_templates_required_subscription_plans; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_templates_required_subscription_plans ON public.templates USING gin (required_subscription_plans);


--
-- Name: idx_vision_forms_final_website; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_final_website ON public.vision_forms USING btree (final_website_url) WHERE (final_website_url IS NOT NULL);


--
-- Name: idx_vision_forms_is_launched; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_is_launched ON public.vision_forms USING btree (is_launched);


--
-- Name: idx_vision_forms_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_order_id ON public.vision_forms USING btree (order_id);


--
-- Name: idx_vision_forms_plan_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_plan_name ON public.vision_forms USING btree (plan_name);


--
-- Name: idx_vision_forms_preview_image; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_preview_image ON public.vision_forms USING btree (preview_image_url) WHERE (preview_image_url IS NOT NULL);


--
-- Name: idx_vision_forms_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vision_forms_user_id ON public.vision_forms USING btree (user_id);


--
-- Name: idx_webhook_events_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_store_id ON public.webhook_events USING btree (store_id);


--
-- Name: idx_webhook_events_stripe_event_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_webhook_events_stripe_event_id ON public.webhook_events USING btree (stripe_event_id);


--
-- Name: order_items_variant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_items_variant_id_idx ON public.order_items USING btree (variant_id) WHERE (variant_id IS NOT NULL);


--
-- Name: orders_stripe_session_id_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX orders_stripe_session_id_unique_idx ON public.orders USING btree (stripe_session_id) WHERE (stripe_session_id IS NOT NULL);


--
-- Name: profiles_stripe_reconciliation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX profiles_stripe_reconciliation_idx ON public.profiles USING btree (stripe_billing_checked_at NULLS FIRST, id) WHERE (stripe_subscription_id IS NOT NULL);


--
-- Name: project_notes_store_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX project_notes_store_id_idx ON public.project_notes USING btree (store_id, created_at);


--
-- Name: store_usage_credits_store_month_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_usage_credits_store_month_idx ON public.store_usage_credits USING btree (store_id, month);


--
-- Name: storefront_unlock_attempts_store_ip_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX storefront_unlock_attempts_store_ip_created_idx ON public.storefront_unlock_attempts USING btree (store_id, ip_hash, created_at DESC);


--
-- Name: stores_custom_domain_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX stores_custom_domain_unique_idx ON public.stores USING btree (lower(custom_domain)) WHERE (custom_domain IS NOT NULL);


--
-- Name: stores_subdomain_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX stores_subdomain_unique_idx ON public.stores USING btree (lower(subdomain)) WHERE (subdomain IS NOT NULL);


--
-- Name: vision_forms check_vision_form_entitlement; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_vision_form_entitlement BEFORE INSERT ON public.vision_forms FOR EACH ROW EXECUTE FUNCTION public.check_vision_form_entitlement();


--
-- Name: stores guard_storefront_access_fields; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_storefront_access_fields BEFORE INSERT OR UPDATE ON public.stores FOR EACH ROW EXECUTE FUNCTION public.guard_storefront_access_fields();


--
-- Name: vision_forms guard_vision_publication_fields; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_vision_publication_fields BEFORE INSERT OR UPDATE ON public.vision_forms FOR EACH ROW EXECUTE FUNCTION public.guard_vision_publication_fields();


--
-- Name: products products_guard_custom_content; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER products_guard_custom_content BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard_products_custom_content();


--
-- Name: profiles protect_profile_privileges; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_profile_privileges BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileges();


--
-- Name: stores protect_stores_hosted_site; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_stores_hosted_site BEFORE INSERT OR UPDATE ON public.stores FOR EACH ROW EXECUTE FUNCTION public.protect_stores_hosted_site();


--
-- Name: profiles protect_stripe_billing_timestamps; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_stripe_billing_timestamps BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_stripe_billing_timestamps();


--
-- Name: products trg_enforce_store_product_quota; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_enforce_store_product_quota BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_store_product_quota();


--
-- Name: store_domains trg_store_domains_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_store_domains_updated_at BEFORE UPDATE ON public.store_domains FOR EACH ROW EXECUTE FUNCTION public.update_store_domains_updated_at();


--
-- Name: store_onboarding_tasks trg_store_onboarding_tasks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_store_onboarding_tasks_updated_at BEFORE UPDATE ON public.store_onboarding_tasks FOR EACH ROW EXECUTE FUNCTION public.update_store_onboarding_tasks_updated_at();


--
-- Name: store_pages trg_store_pages_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_store_pages_updated_at BEFORE UPDATE ON public.store_pages FOR EACH ROW EXECUTE FUNCTION public.update_store_pages_updated_at();


--
-- Name: store_theme_configs trg_store_theme_configs_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_store_theme_configs_updated_at BEFORE UPDATE ON public.store_theme_configs FOR EACH ROW EXECUTE FUNCTION public.update_store_theme_configs_updated_at();


--
-- Name: stores trg_stores_protect_columns; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_stores_protect_columns BEFORE UPDATE ON public.stores FOR EACH ROW EXECUTE FUNCTION public.protect_stores_columns();


--
-- Name: stores trg_stores_protect_insert; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_stores_protect_insert BEFORE INSERT ON public.stores FOR EACH ROW EXECUTE FUNCTION public.protect_stores_insert();


--
-- Name: categories update_category_parent_name; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_category_parent_name BEFORE INSERT OR UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.update_parent_name();


--
-- Name: customer_addresses update_customer_addresses_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_customer_addresses_updated_at BEFORE UPDATE ON public.customer_addresses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: headless_templates update_headless_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_headless_templates_updated_at BEFORE UPDATE ON public.headless_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: addon_purchases addon_purchases_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.addon_purchases
    ADD CONSTRAINT addon_purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: admin_thread_flags admin_thread_flags_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_thread_flags
    ADD CONSTRAINT admin_thread_flags_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: admin_thread_flags admin_thread_flags_vision_form_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_thread_flags
    ADD CONSTRAINT admin_thread_flags_vision_form_id_fkey FOREIGN KEY (vision_form_id) REFERENCES public.vision_forms(id) ON DELETE CASCADE;


--
-- Name: categories categories_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: categories categories_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: contact_messages contact_messages_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contact_messages
    ADD CONSTRAINT contact_messages_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: customer_addresses customer_addresses_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customers customers_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: discounts discounts_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: vision_forms fk_template; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vision_forms
    ADD CONSTRAINT fk_template FOREIGN KEY (template_id) REFERENCES public.templates(id) ON DELETE SET NULL;


--
-- Name: headless_template_versions headless_template_versions_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headless_template_versions
    ADD CONSTRAINT headless_template_versions_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.headless_templates(id) ON DELETE CASCADE;


--
-- Name: headless_template_versions headless_template_versions_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headless_template_versions
    ADD CONSTRAINT headless_template_versions_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);


--
-- Name: headless_templates headless_templates_current_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.headless_templates
    ADD CONSTRAINT headless_templates_current_version_id_fkey FOREIGN KEY (current_version_id) REFERENCES public.headless_template_versions(id);


--
-- Name: kit_files kit_files_one_time_purchase_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kit_files
    ADD CONSTRAINT kit_files_one_time_purchase_id_fkey FOREIGN KEY (one_time_purchase_id) REFERENCES public.one_time_purchases(id) ON DELETE CASCADE;


--
-- Name: kit_files kit_files_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kit_files
    ADD CONSTRAINT kit_files_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: magic_link_tokens magic_link_tokens_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.magic_link_tokens
    ADD CONSTRAINT magic_link_tokens_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: one_time_purchases one_time_purchases_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.one_time_purchases
    ADD CONSTRAINT one_time_purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;


--
-- Name: order_items order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: order_items order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: orders orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: orders orders_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: product_categories product_categories_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE CASCADE;


--
-- Name: product_categories product_categories_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_categories
    ADD CONSTRAINT product_categories_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_option_groups product_option_groups_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_groups
    ADD CONSTRAINT product_option_groups_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_option_values product_option_values_option_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_option_values
    ADD CONSTRAINT product_option_values_option_group_id_fkey FOREIGN KEY (option_group_id) REFERENCES public.product_option_groups(id) ON DELETE CASCADE;


--
-- Name: product_variant_options product_variant_options_option_value_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variant_options
    ADD CONSTRAINT product_variant_options_option_value_id_fkey FOREIGN KEY (option_value_id) REFERENCES public.product_option_values(id) ON DELETE CASCADE;


--
-- Name: product_variant_options product_variant_options_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variant_options
    ADD CONSTRAINT product_variant_options_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE CASCADE;


--
-- Name: product_variants product_variants_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: products products_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: products products_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: project_notes project_notes_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_notes
    ADD CONSTRAINT project_notes_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE SET NULL;


--
-- Name: project_notes project_notes_vision_form_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_notes
    ADD CONSTRAINT project_notes_vision_form_id_fkey FOREIGN KEY (vision_form_id) REFERENCES public.vision_forms(id);


--
-- Name: shipping_methods shipping_methods_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_methods
    ADD CONSTRAINT shipping_methods_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_access_secrets store_access_secrets_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_access_secrets
    ADD CONSTRAINT store_access_secrets_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_admin_actions store_admin_actions_admin_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_admin_actions
    ADD CONSTRAINT store_admin_actions_admin_user_id_fkey FOREIGN KEY (admin_user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: store_admin_actions store_admin_actions_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_admin_actions
    ADD CONSTRAINT store_admin_actions_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_billing_settings store_billing_settings_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_billing_settings
    ADD CONSTRAINT store_billing_settings_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_custom_content store_custom_content_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_custom_content
    ADD CONSTRAINT store_custom_content_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_domains store_domains_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_events store_events_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_events
    ADD CONSTRAINT store_events_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: store_events store_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_events
    ADD CONSTRAINT store_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;


--
-- Name: store_events store_events_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_events
    ADD CONSTRAINT store_events_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_onboarding_tasks store_onboarding_tasks_assigned_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_onboarding_tasks
    ADD CONSTRAINT store_onboarding_tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: store_onboarding_tasks store_onboarding_tasks_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_onboarding_tasks
    ADD CONSTRAINT store_onboarding_tasks_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_pages store_pages_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_pages
    ADD CONSTRAINT store_pages_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_provisioning_jobs store_provisioning_jobs_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_provisioning_jobs
    ADD CONSTRAINT store_provisioning_jobs_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_status_history store_status_history_changed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_status_history
    ADD CONSTRAINT store_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: store_status_history store_status_history_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_status_history
    ADD CONSTRAINT store_status_history_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_theme_configs store_theme_configs_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_theme_configs
    ADD CONSTRAINT store_theme_configs_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_usage_alerts store_usage_alerts_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_alerts
    ADD CONSTRAINT store_usage_alerts_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_usage_credits store_usage_credits_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_credits
    ADD CONSTRAINT store_usage_credits_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: store_usage_daily store_usage_daily_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_usage_daily
    ADD CONSTRAINT store_usage_daily_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: storefront_unlock_attempts storefront_unlock_attempts_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.storefront_unlock_attempts
    ADD CONSTRAINT storefront_unlock_attempts_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;


--
-- Name: stores stores_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: stores stores_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.templates(id);


--
-- Name: subscription_events subscription_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subscription_events
    ADD CONSTRAINT subscription_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: templates templates_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.templates
    ADD CONSTRAINT templates_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.template_categories(id);


--
-- Name: vision_forms vision_forms_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vision_forms
    ADD CONSTRAINT vision_forms_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: webhook_events webhook_events_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_events
    ADD CONSTRAINT webhook_events_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE SET NULL;


--
-- Name: subscription_events Admins can delete any subscription event; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can delete any subscription event" ON public.subscription_events FOR DELETE USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: kit_files Admins can delete kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can delete kit files" ON public.kit_files FOR DELETE USING ((auth.role() = 'service_role'::text));


--
-- Name: subscription_events Admins can insert any subscription event; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can insert any subscription event" ON public.subscription_events FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: kit_files Admins can insert kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can insert kit files" ON public.kit_files FOR INSERT WITH CHECK ((auth.role() = 'service_role'::text));


--
-- Name: store_domains Admins can manage store domains; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can manage store domains" ON public.store_domains TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: customers Admins can read all customers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can read all customers" ON public.customers FOR SELECT TO authenticated USING (public.is_admin());


--
-- Name: discounts Admins can read all discounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can read all discounts" ON public.discounts FOR SELECT TO authenticated USING (public.is_admin());


--
-- Name: vision_forms Admins can read all vision forms; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can read all vision forms" ON public.vision_forms FOR SELECT TO authenticated USING (public.is_admin());


--
-- Name: subscription_events Admins can update any subscription event; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can update any subscription event" ON public.subscription_events FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: vision_forms Admins can update any vision form; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can update any vision form" ON public.vision_forms FOR UPDATE USING (((auth.role() = 'authenticated'::text) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: kit_files Admins can update kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can update kit files" ON public.kit_files FOR UPDATE USING ((auth.role() = 'service_role'::text));


--
-- Name: profiles Admins can view all profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (public.is_admin());


--
-- Name: subscription_events Admins can view all subscription events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Admins can view all subscription events" ON public.subscription_events FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: vision_forms Allow authenticated insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated insert" ON public.vision_forms FOR INSERT WITH CHECK (((auth.role() = 'authenticated'::text) AND (user_id = auth.uid())));


--
-- Name: templates Allow authenticated insert on templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow authenticated insert on templates" ON public.templates FOR INSERT TO authenticated WITH CHECK ((auth.uid() IS NOT NULL));


--
-- Name: templates Allow delete for all authenticated users; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow delete for all authenticated users" ON public.templates FOR DELETE USING ((auth.role() = 'authenticated'::text));


--
-- Name: templates Allow public select on templates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow public select on templates" ON public.templates FOR SELECT USING (true);


--
-- Name: orders Allow read for store owners; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow read for store owners" ON public.orders FOR SELECT USING ((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))));


--
-- Name: template_categories Allow select for all users; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow select for all users" ON public.template_categories FOR SELECT USING ((auth.role() = 'authenticated'::text));


--
-- Name: customers Allow service role access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow service role access" ON public.customers USING ((auth.role() = 'service_role'::text));


--
-- Name: customer_addresses Allow service role access addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow service role access addresses" ON public.customer_addresses USING ((auth.role() = 'service_role'::text));


--
-- Name: magic_link_tokens Allow service role access tokens; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow service role access tokens" ON public.magic_link_tokens USING ((auth.role() = 'service_role'::text));


--
-- Name: templates Allow update for all authenticated users; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow update for all authenticated users" ON public.templates FOR UPDATE USING ((auth.role() = 'authenticated'::text));


--
-- Name: customer_addresses Customers can access their own addresses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Customers can access their own addresses" ON public.customer_addresses USING ((customer_id IN ( SELECT customers.id
   FROM public.customers
  WHERE (customers.email = (auth.jwt() ->> 'email'::text)))));


--
-- Name: magic_link_tokens Customers can access their own magic link tokens; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Customers can access their own magic link tokens" ON public.magic_link_tokens USING ((customer_id IN ( SELECT customers.id
   FROM public.customers
  WHERE (customers.email = (auth.jwt() ->> 'email'::text)))));


--
-- Name: customers Customers can read own data; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Customers can read own data" ON public.customers FOR SELECT USING ((email = (auth.jwt() ->> 'email'::text)));


--
-- Name: customers Customers can update own data; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Customers can update own data" ON public.customers FOR UPDATE USING ((email = (auth.jwt() ->> 'email'::text)));


--
-- Name: stores Owners can insert own stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can insert own stores" ON public.stores FOR INSERT WITH CHECK ((auth.uid() = owner_id));


--
-- Name: stores Owners can update own active stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can update own active stores" ON public.stores FOR UPDATE TO authenticated USING (((auth.uid() = owner_id) AND (public_status <> 'trashed'::text))) WITH CHECK (((auth.uid() = owner_id) AND (public_status <> 'trashed'::text)));


--
-- Name: store_domains Owners can view own store domains; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can view own store domains" ON public.store_domains FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.stores s
  WHERE ((s.id = store_domains.store_id) AND (s.owner_id = auth.uid())))));


--
-- Name: stores Owners can view own stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners can view own stores" ON public.stores FOR SELECT USING ((auth.uid() = owner_id));


--
-- Name: products Public can read products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can read products" ON public.products FOR SELECT USING (public.is_store_publicly_accessible(store_id));


--
-- Name: store_domains Public can read verified store domains; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can read verified store domains" ON public.store_domains FOR SELECT TO authenticated, anon USING ((verification_status = 'verified'::text));


--
-- Name: stores Public can view active stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public can view active stores" ON public.stores FOR SELECT USING (public.is_store_publicly_accessible(id));


--
-- Name: template_categories Public read access to template categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Public read access to template categories" ON public.template_categories FOR SELECT USING (true);


--
-- Name: kit_files Service role can delete kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can delete kit files" ON public.kit_files FOR DELETE USING ((auth.role() = 'service_role'::text));


--
-- Name: template_categories Service role can insert categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can insert categories" ON public.template_categories FOR INSERT WITH CHECK ((auth.role() = 'service_role'::text));


--
-- Name: kit_files Service role can insert kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can insert kit files" ON public.kit_files FOR INSERT WITH CHECK ((auth.role() = 'service_role'::text));


--
-- Name: profiles Service role can read profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can read profiles" ON public.profiles FOR SELECT USING ((auth.role() = 'service_role'::text));


--
-- Name: kit_files Service role can update kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can update kit files" ON public.kit_files FOR UPDATE USING ((auth.role() = 'service_role'::text));


--
-- Name: profiles Service role can update subscription data; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Service role can update subscription data" ON public.profiles FOR UPDATE USING ((auth.role() = 'service_role'::text));


--
-- Name: discounts Store owners can access their discounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can access their discounts" ON public.discounts USING ((EXISTS ( SELECT 1
   FROM public.stores
  WHERE ((stores.id = discounts.store_id) AND (stores.owner_id = auth.uid())))));


--
-- Name: products Store owners can access their products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can access their products" ON public.products USING ((EXISTS ( SELECT 1
   FROM public.stores
  WHERE ((stores.id = products.store_id) AND (stores.owner_id = auth.uid())))));


--
-- Name: products Store owners can insert their products; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can insert their products" ON public.products FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.stores
  WHERE ((stores.id = products.store_id) AND (stores.owner_id = auth.uid())))));


--
-- Name: categories Store owners can manage their own categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can manage their own categories" ON public.categories USING ((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))));


--
-- Name: shipping_methods Store owners can manage their own shipping methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can manage their own shipping methods" ON public.shipping_methods USING ((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))));


--
-- Name: customers Store owners can read their customers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can read their customers" ON public.customers FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.stores s
  WHERE ((s.id = customers.store_id) AND (s.owner_id = auth.uid())))));


--
-- Name: categories Store owners can read their own categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can read their own categories" ON public.categories FOR SELECT USING ((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))));


--
-- Name: shipping_methods Store owners can read their own shipping methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Store owners can read their own shipping methods" ON public.shipping_methods FOR SELECT USING ((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))));


--
-- Name: profiles Users can delete own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can delete own profile" ON public.profiles FOR DELETE USING ((auth.uid() = id));


--
-- Name: profiles Users can insert own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK ((auth.uid() = id));


--
-- Name: one_time_purchases Users can insert their own one-time purchases; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own one-time purchases" ON public.one_time_purchases FOR INSERT WITH CHECK ((auth.uid() = user_id));


--
-- Name: profiles Users can insert their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK ((auth.uid() = id));


--
-- Name: stores Users can insert their own store; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own store" ON public.stores FOR INSERT WITH CHECK ((owner_id = auth.uid()));


--
-- Name: subscription_events Users can insert their own subscription events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can insert their own subscription events" ON public.subscription_events FOR INSERT WITH CHECK ((auth.uid() = user_id));


--
-- Name: vision_forms Users can read own vision forms; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can read own vision forms" ON public.vision_forms FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: profiles Users can update own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING ((auth.uid() = id));


--
-- Name: profiles Users can update safe profile fields; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update safe profile fields" ON public.profiles FOR UPDATE USING ((auth.uid() = id)) WITH CHECK (((auth.uid() = id) AND (NOT (is_admin IS DISTINCT FROM ( SELECT p.is_admin
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (subscription_status IS DISTINCT FROM ( SELECT p.subscription_status
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (subscription_plan IS DISTINCT FROM ( SELECT p.subscription_plan
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (stripe_customer_id IS DISTINCT FROM ( SELECT p.stripe_customer_id
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (stripe_subscription_id IS DISTINCT FROM ( SELECT p.stripe_subscription_id
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (has_used_launch_store IS DISTINCT FROM ( SELECT p.has_used_launch_store
   FROM public.profiles p
  WHERE (p.id = auth.uid())))) AND (NOT (has_used_starter_site IS DISTINCT FROM ( SELECT p.has_used_starter_site
   FROM public.profiles p
  WHERE (p.id = auth.uid()))))));


--
-- Name: subscription_events Users can update their own subscription events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can update their own subscription events" ON public.subscription_events FOR UPDATE USING ((auth.uid() = user_id));


--
-- Name: store_billing_settings Users can view billing for own stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view billing for own stores" ON public.store_billing_settings FOR SELECT USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: profiles Users can view own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING ((auth.uid() = id));


--
-- Name: subscription_events Users can view own subscription events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view own subscription events" ON public.subscription_events FOR SELECT USING (((user_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: kit_files Users can view their own kit files; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own kit files" ON public.kit_files FOR SELECT USING (((auth.uid())::text = (user_id)::text));


--
-- Name: one_time_purchases Users can view their own one-time purchases; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own one-time purchases" ON public.one_time_purchases FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: profiles Users can view their own profile; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT USING ((auth.uid() = id));


--
-- Name: subscription_events Users can view their own subscription events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Users can view their own subscription events" ON public.subscription_events FOR SELECT USING ((auth.uid() = user_id));


--
-- Name: addon_purchases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.addon_purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: addon_purchases addon_purchases_owner_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY addon_purchases_owner_select ON public.addon_purchases FOR SELECT TO authenticated USING ((user_id = auth.uid()));


--
-- Name: admin_audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: store_pages admin_full_access_store_pages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_full_access_store_pages ON public.store_pages USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))));


--
-- Name: stores admin_full_access_stores; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_full_access_stores ON public.stores USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))));


--
-- Name: admin_plan_override_audit; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_plan_override_audit ENABLE ROW LEVEL SECURITY;

--
-- Name: admin_thread_flags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admin_thread_flags ENABLE ROW LEVEL SECURITY;

--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: categories categories_force_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY categories_force_update ON public.categories FOR UPDATE TO authenticated USING (true) WITH CHECK (true);


--
-- Name: categories categories_owner_all_v2; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY categories_owner_all_v2 ON public.categories TO authenticated USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))) WITH CHECK (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: categories categories_public_read_v3; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY categories_public_read_v3 ON public.categories FOR SELECT TO authenticated, anon USING (public.is_store_publicly_accessible(store_id));


--
-- Name: contact_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: contact_messages contact_messages_admin_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY contact_messages_admin_select ON public.contact_messages FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: contact_messages contact_messages_admin_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY contact_messages_admin_update ON public.contact_messages FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true)))));


--
-- Name: customer_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: customers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

--
-- Name: discounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.discounts ENABLE ROW LEVEL SECURITY;

--
-- Name: headless_template_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.headless_template_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: headless_template_versions headless_template_versions_admin_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY headless_template_versions_admin_all ON public.headless_template_versions USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))));


--
-- Name: headless_template_versions headless_template_versions_read_public; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY headless_template_versions_read_public ON public.headless_template_versions FOR SELECT USING (((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))) OR (status = 'published'::text)));


--
-- Name: headless_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.headless_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: headless_templates headless_templates_admin_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY headless_templates_admin_all ON public.headless_templates USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))));


--
-- Name: headless_templates headless_templates_read_public; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY headless_templates_read_public ON public.headless_templates FOR SELECT USING (((is_active = true) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: kit_files; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.kit_files ENABLE ROW LEVEL SECURITY;

--
-- Name: magic_link_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.magic_link_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: one_time_purchases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.one_time_purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: product_option_groups option_groups_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_groups_delete_own ON public.product_option_groups FOR DELETE USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_option_groups.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_groups option_groups_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_groups_insert_own ON public.product_option_groups FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_option_groups.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_groups option_groups_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_groups_public_read ON public.product_option_groups FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.products p
  WHERE ((p.id = product_option_groups.product_id) AND public.is_store_publicly_accessible(p.store_id)))));


--
-- Name: product_option_groups option_groups_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_groups_select_own ON public.product_option_groups FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_option_groups.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_groups option_groups_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_groups_update_own ON public.product_option_groups FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_option_groups.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_values option_values_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_values_delete_own ON public.product_option_values FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ((public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_values option_values_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_values_insert_own ON public.product_option_values FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ((public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_values option_values_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_values_public_read ON public.product_option_values FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND public.is_store_publicly_accessible(p.store_id)))));


--
-- Name: product_option_values option_values_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_values_select_own ON public.product_option_values FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ((public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_option_values option_values_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY option_values_update_own ON public.product_option_values FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ((public.product_option_groups og
     JOIN public.products p ON ((og.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((og.id = product_option_values.option_group_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

--
-- Name: plan_limits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;

--
-- Name: plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

--
-- Name: product_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: product_categories product_categories_owner_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_categories_owner_all ON public.product_categories TO authenticated USING ((product_id IN ( SELECT products.id
   FROM public.products
  WHERE (products.store_id IN ( SELECT stores.id
           FROM public.stores
          WHERE (stores.owner_id = auth.uid())))))) WITH CHECK ((product_id IN ( SELECT products.id
   FROM public.products
  WHERE (products.store_id IN ( SELECT stores.id
           FROM public.stores
          WHERE (stores.owner_id = auth.uid()))))));


--
-- Name: product_categories product_categories_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_categories_public_read ON public.product_categories FOR SELECT TO authenticated, anon USING ((EXISTS ( SELECT 1
   FROM public.products p
  WHERE ((p.id = product_categories.product_id) AND public.is_store_publicly_accessible(p.store_id)))));


--
-- Name: product_option_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_option_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: product_option_values; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_option_values ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variant_options; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variant_options ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: project_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: store_pages public_read_published_store_pages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY public_read_published_store_pages ON public.store_pages FOR SELECT USING (((is_published = true) AND public.is_store_publicly_accessible(store_id)));


--
-- Name: shipping_methods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_methods ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_methods shipping_methods_merchant_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipping_methods_merchant_all ON public.shipping_methods USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))) WITH CHECK (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: shipping_methods shipping_methods_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipping_methods_public_read ON public.shipping_methods FOR SELECT USING (((active = true) AND public.is_store_publicly_accessible(store_id)));


--
-- Name: site_purge_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.site_purge_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: store_access_secrets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_access_secrets ENABLE ROW LEVEL SECURITY;

--
-- Name: store_admin_actions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_admin_actions ENABLE ROW LEVEL SECURITY;

--
-- Name: store_billing_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_billing_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: store_custom_content; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_custom_content ENABLE ROW LEVEL SECURITY;

--
-- Name: store_custom_content store_custom_content_owner_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_custom_content_owner_select ON public.store_custom_content FOR SELECT USING (((EXISTS ( SELECT 1
   FROM public.stores s
  WHERE ((s.id = store_custom_content.store_id) AND (s.owner_id = auth.uid())))) OR (EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true))))));


--
-- Name: store_custom_content store_custom_content_public_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_custom_content_public_select ON public.store_custom_content FOR SELECT USING (public.is_store_publicly_accessible(store_id));


--
-- Name: store_domains; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_domains ENABLE ROW LEVEL SECURITY;

--
-- Name: store_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_events ENABLE ROW LEVEL SECURITY;

--
-- Name: store_events store_events_insert_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_events_insert_admin ON public.store_events FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))));


--
-- Name: store_events store_events_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_events_select_own ON public.store_events FOR SELECT USING (((store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid()))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true))))));


--
-- Name: store_onboarding_tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_onboarding_tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: store_pages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_pages ENABLE ROW LEVEL SECURITY;

--
-- Name: store_provisioning_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_provisioning_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: store_status_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_status_history ENABLE ROW LEVEL SECURITY;

--
-- Name: store_status_history store_status_history_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_status_history_insert ON public.store_status_history FOR INSERT WITH CHECK (((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))) OR (store_id IN ( SELECT stores.id
   FROM public.stores
  WHERE (stores.owner_id = auth.uid())))));


--
-- Name: store_theme_configs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_theme_configs ENABLE ROW LEVEL SECURITY;

--
-- Name: store_usage_alerts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_usage_alerts ENABLE ROW LEVEL SECURITY;

--
-- Name: store_usage_credits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_usage_credits ENABLE ROW LEVEL SECURITY;

--
-- Name: store_usage_credits store_usage_credits_owner_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_usage_credits_owner_select ON public.store_usage_credits FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.stores s
  WHERE ((s.id = store_usage_credits.store_id) AND (s.owner_id = auth.uid())))));


--
-- Name: store_usage_daily; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_usage_daily ENABLE ROW LEVEL SECURITY;

--
-- Name: storefront_unlock_attempts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.storefront_unlock_attempts ENABLE ROW LEVEL SECURITY;

--
-- Name: stores; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

--
-- Name: stores stores_merchant_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY stores_merchant_select_own ON public.stores FOR SELECT TO authenticated USING (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE ((p.id = auth.uid()) AND (p.is_admin = true))))));


--
-- Name: stripe_webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: subscription_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

--
-- Name: template_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.template_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

--
-- Name: product_variant_options variant_options_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variant_options_delete_own ON public.product_variant_options FOR DELETE USING ((EXISTS ( SELECT 1
   FROM ((public.product_variants v
     JOIN public.products p ON ((v.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((v.id = product_variant_options.variant_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variant_options variant_options_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variant_options_insert_own ON public.product_variant_options FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM ((public.product_variants v
     JOIN public.products p ON ((v.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((v.id = product_variant_options.variant_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variant_options variant_options_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variant_options_public_read ON public.product_variant_options FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.product_variants v
     JOIN public.products p ON ((p.id = v.product_id)))
  WHERE ((v.id = product_variant_options.variant_id) AND public.is_store_publicly_accessible(p.store_id)))));


--
-- Name: product_variant_options variant_options_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variant_options_select_own ON public.product_variant_options FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ((public.product_variants v
     JOIN public.products p ON ((v.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((v.id = product_variant_options.variant_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variant_options variant_options_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variant_options_update_own ON public.product_variant_options FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ((public.product_variants v
     JOIN public.products p ON ((v.product_id = p.id)))
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((v.id = product_variant_options.variant_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variants variants_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variants_delete_own ON public.product_variants FOR DELETE USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_variants.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variants variants_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variants_insert_own ON public.product_variants FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_variants.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variants variants_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variants_public_read ON public.product_variants FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.products p
  WHERE ((p.id = product_variants.product_id) AND public.is_store_publicly_accessible(p.store_id)))));


--
-- Name: product_variants variants_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variants_select_own ON public.product_variants FOR SELECT USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_variants.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: product_variants variants_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY variants_update_own ON public.product_variants FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM (public.products p
     JOIN public.stores s ON ((p.store_id = s.id)))
  WHERE ((p.id = product_variants.product_id) AND ((s.owner_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM public.profiles
          WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))))));


--
-- Name: vision_forms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vision_forms ENABLE ROW LEVEL SECURITY;

--
-- Name: waiting_list; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.waiting_list ENABLE ROW LEVEL SECURITY;

--
-- Name: webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION check_vision_form_entitlement(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.check_vision_form_entitlement() FROM PUBLIC;
GRANT ALL ON FUNCTION public.check_vision_form_entitlement() TO service_role;


--
-- Name: FUNCTION cleanup_expired_tokens(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.cleanup_expired_tokens() TO anon;
GRANT ALL ON FUNCTION public.cleanup_expired_tokens() TO authenticated;
GRANT ALL ON FUNCTION public.cleanup_expired_tokens() TO service_role;


--
-- Name: FUNCTION current_user_is_platform_admin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.current_user_is_platform_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.current_user_is_platform_admin() TO anon;
GRANT ALL ON FUNCTION public.current_user_is_platform_admin() TO authenticated;
GRANT ALL ON FUNCTION public.current_user_is_platform_admin() TO service_role;


--
-- Name: FUNCTION decrement_order_item_stock(p_order_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.decrement_order_item_stock(p_order_item_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.decrement_order_item_stock(p_order_item_id uuid) TO service_role;


--
-- Name: FUNCTION decrement_product_stock(p_product_id uuid, p_quantity integer); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.decrement_product_stock(p_product_id uuid, p_quantity integer) TO anon;
GRANT ALL ON FUNCTION public.decrement_product_stock(p_product_id uuid, p_quantity integer) TO authenticated;
GRANT ALL ON FUNCTION public.decrement_product_stock(p_product_id uuid, p_quantity integer) TO service_role;


--
-- Name: FUNCTION disable_expired_grace_sites(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.disable_expired_grace_sites() TO anon;
GRANT ALL ON FUNCTION public.disable_expired_grace_sites() TO authenticated;
GRANT ALL ON FUNCTION public.disable_expired_grace_sites() TO service_role;


--
-- Name: FUNCTION enforce_store_product_quota(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.enforce_store_product_quota() TO anon;
GRANT ALL ON FUNCTION public.enforce_store_product_quota() TO authenticated;
GRANT ALL ON FUNCTION public.enforce_store_product_quota() TO service_role;


--
-- Name: FUNCTION get_active_admin_plan_override(p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_active_admin_plan_override(p_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_active_admin_plan_override(p_user_id uuid) TO service_role;


--
-- Name: FUNCTION get_effective_access_plan(p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_effective_access_plan(p_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_effective_access_plan(p_user_id uuid) TO service_role;


--
-- Name: FUNCTION get_my_admin_plan_override(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_my_admin_plan_override() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_admin_plan_override() TO service_role;
GRANT ALL ON FUNCTION public.get_my_admin_plan_override() TO authenticated;


--
-- Name: FUNCTION get_store_entitlements(p_store_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.get_store_entitlements(p_store_id uuid) TO anon;
GRANT ALL ON FUNCTION public.get_store_entitlements(p_store_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.get_store_entitlements(p_store_id uuid) TO service_role;


--
-- Name: FUNCTION guard_products_custom_content(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.guard_products_custom_content() TO anon;
GRANT ALL ON FUNCTION public.guard_products_custom_content() TO authenticated;
GRANT ALL ON FUNCTION public.guard_products_custom_content() TO service_role;


--
-- Name: FUNCTION guard_storefront_access_fields(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_storefront_access_fields() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_storefront_access_fields() TO anon;
GRANT ALL ON FUNCTION public.guard_storefront_access_fields() TO authenticated;
GRANT ALL ON FUNCTION public.guard_storefront_access_fields() TO service_role;


--
-- Name: FUNCTION guard_vision_publication_fields(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_vision_publication_fields() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_vision_publication_fields() TO anon;
GRANT ALL ON FUNCTION public.guard_vision_publication_fields() TO authenticated;
GRANT ALL ON FUNCTION public.guard_vision_publication_fields() TO service_role;


--
-- Name: FUNCTION handle_email_confirmation(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.handle_email_confirmation() TO anon;
GRANT ALL ON FUNCTION public.handle_email_confirmation() TO authenticated;
GRANT ALL ON FUNCTION public.handle_email_confirmation() TO service_role;


--
-- Name: FUNCTION handle_new_auth_user(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.handle_new_auth_user() TO anon;
GRANT ALL ON FUNCTION public.handle_new_auth_user() TO authenticated;
GRANT ALL ON FUNCTION public.handle_new_auth_user() TO service_role;


--
-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.handle_new_user() TO anon;
GRANT ALL ON FUNCTION public.handle_new_user() TO authenticated;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;


--
-- Name: FUNCTION handle_user_update(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.handle_user_update() TO anon;
GRANT ALL ON FUNCTION public.handle_user_update() TO authenticated;
GRANT ALL ON FUNCTION public.handle_user_update() TO service_role;


--
-- Name: FUNCTION increment_store_usage(p_store_id uuid, p_bytes bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.increment_store_usage(p_store_id uuid, p_bytes bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.increment_store_usage(p_store_id uuid, p_bytes bigint) TO service_role;


--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.is_admin() TO anon;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;
GRANT ALL ON FUNCTION public.is_admin() TO service_role;


--
-- Name: FUNCTION is_store_publicly_accessible(p_store_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.is_store_publicly_accessible(p_store_id uuid) TO anon;
GRANT ALL ON FUNCTION public.is_store_publicly_accessible(p_store_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_store_publicly_accessible(p_store_id uuid) TO service_role;


--
-- Name: FUNCTION list_active_admin_plan_overrides(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.list_active_admin_plan_overrides() FROM PUBLIC;
GRANT ALL ON FUNCTION public.list_active_admin_plan_overrides() TO service_role;


--
-- Name: FUNCTION normalize_entitlement_plan(p_plan text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.normalize_entitlement_plan(p_plan text) TO anon;
GRANT ALL ON FUNCTION public.normalize_entitlement_plan(p_plan text) TO authenticated;
GRANT ALL ON FUNCTION public.normalize_entitlement_plan(p_plan text) TO service_role;


--
-- Name: FUNCTION protect_profile_privileges(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.protect_profile_privileges() TO anon;
GRANT ALL ON FUNCTION public.protect_profile_privileges() TO authenticated;
GRANT ALL ON FUNCTION public.protect_profile_privileges() TO service_role;


--
-- Name: FUNCTION protect_stores_columns(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.protect_stores_columns() TO anon;
GRANT ALL ON FUNCTION public.protect_stores_columns() TO authenticated;
GRANT ALL ON FUNCTION public.protect_stores_columns() TO service_role;


--
-- Name: FUNCTION protect_stores_hosted_site(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.protect_stores_hosted_site() TO anon;
GRANT ALL ON FUNCTION public.protect_stores_hosted_site() TO authenticated;
GRANT ALL ON FUNCTION public.protect_stores_hosted_site() TO service_role;


--
-- Name: FUNCTION protect_stores_insert(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.protect_stores_insert() TO anon;
GRANT ALL ON FUNCTION public.protect_stores_insert() TO authenticated;
GRANT ALL ON FUNCTION public.protect_stores_insert() TO service_role;


--
-- Name: FUNCTION protect_stripe_billing_timestamps(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.protect_stripe_billing_timestamps() TO anon;
GRANT ALL ON FUNCTION public.protect_stripe_billing_timestamps() TO authenticated;
GRANT ALL ON FUNCTION public.protect_stripe_billing_timestamps() TO service_role;


--
-- Name: FUNCTION record_admin_plan_override(p_user_id uuid, p_actor_id uuid, p_action text, p_plan_slug text, p_expires_at timestamp with time zone, p_reason text, p_expected_id bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.record_admin_plan_override(p_user_id uuid, p_actor_id uuid, p_action text, p_plan_slug text, p_expires_at timestamp with time zone, p_reason text, p_expected_id bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_admin_plan_override(p_user_id uuid, p_actor_id uuid, p_action text, p_plan_slug text, p_expires_at timestamp with time zone, p_reason text, p_expected_id bigint) TO service_role;


--
-- Name: FUNCTION resolve_store_gate(p_host text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.resolve_store_gate(p_host text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.resolve_store_gate(p_host text) TO anon;
GRANT ALL ON FUNCTION public.resolve_store_gate(p_host text) TO authenticated;
GRANT ALL ON FUNCTION public.resolve_store_gate(p_host text) TO service_role;


--
-- Name: FUNCTION resolve_store_host(p_host text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.resolve_store_host(p_host text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.resolve_store_host(p_host text) TO anon;
GRANT ALL ON FUNCTION public.resolve_store_host(p_host text) TO authenticated;
GRANT ALL ON FUNCTION public.resolve_store_host(p_host text) TO service_role;


--
-- Name: FUNCTION store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text) TO anon;
GRANT ALL ON FUNCTION public.store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text) TO authenticated;
GRANT ALL ON FUNCTION public.store_effective_state(p_public_status text, p_billing_status text, p_is_disabled boolean, p_access_mode text) TO service_role;


--
-- Name: FUNCTION store_image_path_owned_by_me(object_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_image_path_owned_by_me(object_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_image_path_owned_by_me(object_name text) TO anon;
GRANT ALL ON FUNCTION public.store_image_path_owned_by_me(object_name text) TO authenticated;
GRANT ALL ON FUNCTION public.store_image_path_owned_by_me(object_name text) TO service_role;


--
-- Name: FUNCTION sync_profile_stripe_billing(p_subscription_id text, p_checked_at timestamp with time zone, p_status text, p_period_end timestamp with time zone, p_customer_id text, p_subscription_created_at timestamp with time zone, p_user_id uuid, p_plan text, p_frequency text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sync_profile_stripe_billing(p_subscription_id text, p_checked_at timestamp with time zone, p_status text, p_period_end timestamp with time zone, p_customer_id text, p_subscription_created_at timestamp with time zone, p_user_id uuid, p_plan text, p_frequency text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_profile_stripe_billing(p_subscription_id text, p_checked_at timestamp with time zone, p_status text, p_period_end timestamp with time zone, p_customer_id text, p_subscription_created_at timestamp with time zone, p_user_id uuid, p_plan text, p_frequency text) TO service_role;


--
-- Name: FUNCTION update_parent_name(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_parent_name() TO anon;
GRANT ALL ON FUNCTION public.update_parent_name() TO authenticated;
GRANT ALL ON FUNCTION public.update_parent_name() TO service_role;


--
-- Name: FUNCTION update_store_domains_updated_at(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_store_domains_updated_at() TO anon;
GRANT ALL ON FUNCTION public.update_store_domains_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.update_store_domains_updated_at() TO service_role;


--
-- Name: FUNCTION update_store_onboarding_tasks_updated_at(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_store_onboarding_tasks_updated_at() TO anon;
GRANT ALL ON FUNCTION public.update_store_onboarding_tasks_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.update_store_onboarding_tasks_updated_at() TO service_role;


--
-- Name: FUNCTION update_store_pages_updated_at(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_store_pages_updated_at() TO anon;
GRANT ALL ON FUNCTION public.update_store_pages_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.update_store_pages_updated_at() TO service_role;


--
-- Name: FUNCTION update_store_theme_configs_updated_at(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_store_theme_configs_updated_at() TO anon;
GRANT ALL ON FUNCTION public.update_store_theme_configs_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.update_store_theme_configs_updated_at() TO service_role;


--
-- Name: FUNCTION update_updated_at_column(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.update_updated_at_column() TO anon;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO authenticated;
GRANT ALL ON FUNCTION public.update_updated_at_column() TO service_role;


--
-- Name: TABLE addon_purchases; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.addon_purchases TO anon;
GRANT ALL ON TABLE public.addon_purchases TO authenticated;
GRANT ALL ON TABLE public.addon_purchases TO service_role;


--
-- Name: TABLE admin_audit_logs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.admin_audit_logs TO anon;
GRANT ALL ON TABLE public.admin_audit_logs TO authenticated;
GRANT ALL ON TABLE public.admin_audit_logs TO service_role;


--
-- Name: TABLE admin_plan_override_audit; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.admin_plan_override_audit TO service_role;


--
-- Name: SEQUENCE admin_plan_override_audit_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.admin_plan_override_audit_id_seq TO anon;
GRANT ALL ON SEQUENCE public.admin_plan_override_audit_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.admin_plan_override_audit_id_seq TO service_role;


--
-- Name: TABLE admin_thread_flags; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.admin_thread_flags TO service_role;


--
-- Name: TABLE categories; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.categories TO anon;
GRANT ALL ON TABLE public.categories TO authenticated;
GRANT ALL ON TABLE public.categories TO service_role;


--
-- Name: TABLE contact_messages; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.contact_messages TO anon;
GRANT ALL ON TABLE public.contact_messages TO authenticated;
GRANT ALL ON TABLE public.contact_messages TO service_role;


--
-- Name: TABLE customer_addresses; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.customer_addresses TO anon;
GRANT ALL ON TABLE public.customer_addresses TO authenticated;
GRANT ALL ON TABLE public.customer_addresses TO service_role;


--
-- Name: TABLE customers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.customers TO authenticated;
GRANT ALL ON TABLE public.customers TO service_role;


--
-- Name: TABLE discounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.discounts TO authenticated;
GRANT ALL ON TABLE public.discounts TO service_role;


--
-- Name: TABLE headless_template_versions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.headless_template_versions TO anon;
GRANT ALL ON TABLE public.headless_template_versions TO authenticated;
GRANT ALL ON TABLE public.headless_template_versions TO service_role;


--
-- Name: TABLE headless_templates; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.headless_templates TO anon;
GRANT ALL ON TABLE public.headless_templates TO authenticated;
GRANT ALL ON TABLE public.headless_templates TO service_role;


--
-- Name: TABLE kit_files; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.kit_files TO anon;
GRANT ALL ON TABLE public.kit_files TO authenticated;
GRANT ALL ON TABLE public.kit_files TO service_role;


--
-- Name: TABLE magic_link_tokens; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.magic_link_tokens TO anon;
GRANT ALL ON TABLE public.magic_link_tokens TO authenticated;
GRANT ALL ON TABLE public.magic_link_tokens TO service_role;


--
-- Name: TABLE one_time_purchases; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.one_time_purchases TO anon;
GRANT ALL ON TABLE public.one_time_purchases TO authenticated;
GRANT ALL ON TABLE public.one_time_purchases TO service_role;


--
-- Name: TABLE order_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_items TO authenticated;
GRANT ALL ON TABLE public.order_items TO service_role;


--
-- Name: TABLE orders; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.orders TO authenticated;
GRANT ALL ON TABLE public.orders TO service_role;


--
-- Name: TABLE plan_limits; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.plan_limits TO anon;
GRANT ALL ON TABLE public.plan_limits TO authenticated;
GRANT ALL ON TABLE public.plan_limits TO service_role;


--
-- Name: TABLE plans; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.plans TO anon;
GRANT ALL ON TABLE public.plans TO authenticated;
GRANT ALL ON TABLE public.plans TO service_role;


--
-- Name: TABLE product_categories; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_categories TO anon;
GRANT ALL ON TABLE public.product_categories TO authenticated;
GRANT ALL ON TABLE public.product_categories TO service_role;


--
-- Name: TABLE product_option_groups; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_option_groups TO anon;
GRANT ALL ON TABLE public.product_option_groups TO authenticated;
GRANT ALL ON TABLE public.product_option_groups TO service_role;


--
-- Name: TABLE product_option_values; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_option_values TO anon;
GRANT ALL ON TABLE public.product_option_values TO authenticated;
GRANT ALL ON TABLE public.product_option_values TO service_role;


--
-- Name: TABLE product_variant_options; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_variant_options TO anon;
GRANT ALL ON TABLE public.product_variant_options TO authenticated;
GRANT ALL ON TABLE public.product_variant_options TO service_role;


--
-- Name: TABLE product_variants; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.product_variants TO anon;
GRANT ALL ON TABLE public.product_variants TO authenticated;
GRANT ALL ON TABLE public.product_variants TO service_role;


--
-- Name: TABLE products; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.products TO anon;
GRANT ALL ON TABLE public.products TO authenticated;
GRANT ALL ON TABLE public.products TO service_role;


--
-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.profiles TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;


--
-- Name: TABLE project_notes; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.project_notes TO anon;
GRANT ALL ON TABLE public.project_notes TO authenticated;
GRANT ALL ON TABLE public.project_notes TO service_role;


--
-- Name: TABLE stores; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.stores TO authenticated;
GRANT ALL ON TABLE public.stores TO service_role;


--
-- Name: COLUMN stores.id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(id) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.owner_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(owner_id) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.name; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(name) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.subdomain; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(subdomain) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.branding; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(branding) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.is_disabled; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(is_disabled) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.description; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(description) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.currency; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(currency) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(status) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.stripe_connected; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(stripe_connected) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.social_links; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(social_links) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.footer_headline; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(footer_headline) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.footer_description; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(footer_description) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.logo_url; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(logo_url) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.custom_storefront_url; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(custom_storefront_url) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.public_status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(public_status) ON TABLE public.stores TO anon;


--
-- Name: COLUMN stores.public_notice_copy; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(public_notice_copy) ON TABLE public.stores TO anon;


--
-- Name: TABLE public_stores; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.public_stores TO anon;
GRANT ALL ON TABLE public.public_stores TO authenticated;
GRANT ALL ON TABLE public.public_stores TO service_role;


--
-- Name: TABLE shipping_methods; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.shipping_methods TO anon;
GRANT ALL ON TABLE public.shipping_methods TO authenticated;
GRANT ALL ON TABLE public.shipping_methods TO service_role;


--
-- Name: TABLE site_purge_jobs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.site_purge_jobs TO anon;
GRANT ALL ON TABLE public.site_purge_jobs TO authenticated;
GRANT ALL ON TABLE public.site_purge_jobs TO service_role;


--
-- Name: TABLE store_access_secrets; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_access_secrets TO service_role;


--
-- Name: TABLE store_admin_actions; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_admin_actions TO anon;
GRANT ALL ON TABLE public.store_admin_actions TO authenticated;
GRANT ALL ON TABLE public.store_admin_actions TO service_role;


--
-- Name: TABLE store_billing_settings; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_billing_settings TO anon;
GRANT ALL ON TABLE public.store_billing_settings TO authenticated;
GRANT ALL ON TABLE public.store_billing_settings TO service_role;


--
-- Name: TABLE store_custom_content; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_custom_content TO service_role;
GRANT SELECT ON TABLE public.store_custom_content TO anon;
GRANT SELECT ON TABLE public.store_custom_content TO authenticated;


--
-- Name: TABLE store_domains; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_domains TO authenticated;
GRANT ALL ON TABLE public.store_domains TO service_role;


--
-- Name: COLUMN store_domains.id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(id) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.store_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(store_id) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.domain; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(domain) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.is_primary; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(is_primary) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.verification_status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(verification_status) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.ssl_status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(ssl_status) ON TABLE public.store_domains TO anon;


--
-- Name: COLUMN store_domains.redirect_target; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(redirect_target) ON TABLE public.store_domains TO anon;


--
-- Name: TABLE store_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_events TO anon;
GRANT ALL ON TABLE public.store_events TO authenticated;
GRANT ALL ON TABLE public.store_events TO service_role;


--
-- Name: TABLE store_onboarding_tasks; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_onboarding_tasks TO anon;
GRANT ALL ON TABLE public.store_onboarding_tasks TO authenticated;
GRANT ALL ON TABLE public.store_onboarding_tasks TO service_role;


--
-- Name: TABLE store_pages; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_pages TO anon;
GRANT ALL ON TABLE public.store_pages TO authenticated;
GRANT ALL ON TABLE public.store_pages TO service_role;


--
-- Name: TABLE store_provisioning_jobs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_provisioning_jobs TO anon;
GRANT ALL ON TABLE public.store_provisioning_jobs TO authenticated;
GRANT ALL ON TABLE public.store_provisioning_jobs TO service_role;


--
-- Name: TABLE store_status_history; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_status_history TO anon;
GRANT ALL ON TABLE public.store_status_history TO authenticated;
GRANT ALL ON TABLE public.store_status_history TO service_role;


--
-- Name: TABLE store_theme_configs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_theme_configs TO anon;
GRANT ALL ON TABLE public.store_theme_configs TO authenticated;
GRANT ALL ON TABLE public.store_theme_configs TO service_role;


--
-- Name: TABLE store_usage_alerts; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_usage_alerts TO anon;
GRANT ALL ON TABLE public.store_usage_alerts TO authenticated;
GRANT ALL ON TABLE public.store_usage_alerts TO service_role;


--
-- Name: TABLE store_usage_credits; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_usage_credits TO anon;
GRANT ALL ON TABLE public.store_usage_credits TO authenticated;
GRANT ALL ON TABLE public.store_usage_credits TO service_role;


--
-- Name: TABLE store_usage_daily; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_usage_daily TO anon;
GRANT ALL ON TABLE public.store_usage_daily TO authenticated;
GRANT ALL ON TABLE public.store_usage_daily TO service_role;


--
-- Name: TABLE storefront_unlock_attempts; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.storefront_unlock_attempts TO service_role;


--
-- Name: TABLE stripe_webhook_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.stripe_webhook_events TO anon;
GRANT ALL ON TABLE public.stripe_webhook_events TO authenticated;
GRANT ALL ON TABLE public.stripe_webhook_events TO service_role;


--
-- Name: TABLE subscription_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.subscription_events TO anon;
GRANT ALL ON TABLE public.subscription_events TO authenticated;
GRANT ALL ON TABLE public.subscription_events TO service_role;


--
-- Name: TABLE template_categories; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.template_categories TO anon;
GRANT ALL ON TABLE public.template_categories TO authenticated;
GRANT ALL ON TABLE public.template_categories TO service_role;


--
-- Name: TABLE templates; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.templates TO anon;
GRANT ALL ON TABLE public.templates TO authenticated;
GRANT ALL ON TABLE public.templates TO service_role;


--
-- Name: TABLE vision_forms; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.vision_forms TO authenticated;
GRANT ALL ON TABLE public.vision_forms TO service_role;


--
-- Name: TABLE waiting_list; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.waiting_list TO anon;
GRANT ALL ON TABLE public.waiting_list TO authenticated;
GRANT ALL ON TABLE public.waiting_list TO service_role;


--
-- Name: TABLE webhook_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.webhook_events TO anon;
GRANT ALL ON TABLE public.webhook_events TO authenticated;
GRANT ALL ON TABLE public.webhook_events TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--



-- ============================================================================
-- Auth Triggers (auth.users -> public.profiles)
-- ============================================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_email_confirmation();

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_update();

-- ============================================================================
-- Storage Buckets
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('kit-files', 'kit-files', true, 52428800, ARRAY['application/zip', 'application/x-zip-compressed']),
  ('pixeocommerce', 'pixeocommerce', true, NULL, NULL),
  ('products', 'products', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
  ('profile-avatar', 'profile-avatar', true, NULL, NULL),
  ('store-images', 'store-images', true, NULL, NULL),
  ('template-assets', 'template-assets', true, NULL, NULL),
  ('templates-images', 'templates-images', true, NULL, NULL),
  ('variant-images', 'variant-images', true, NULL, NULL),
  ('vision-form-logo', 'vision-form-logo', true, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Storage Object RLS Policies
-- ============================================================================
DROP POLICY IF EXISTS "Admins can upload template assets" ON storage.objects;
CREATE POLICY "Admins can upload template assets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK ((bucket_id = 'template-assets'::text) AND (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true)));

DROP POLICY IF EXISTS "Admins delete store images" ON storage.objects;
CREATE POLICY "Admins delete store images" ON storage.objects
  FOR DELETE TO authenticated
  USING ((bucket_id = 'store-images'::text) AND public.current_user_is_platform_admin());

DROP POLICY IF EXISTS "Admins insert store images" ON storage.objects;
CREATE POLICY "Admins insert store images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK ((bucket_id = 'store-images'::text) AND public.current_user_is_platform_admin());

DROP POLICY IF EXISTS "Admins update store images" ON storage.objects;
CREATE POLICY "Admins update store images" ON storage.objects
  FOR UPDATE TO authenticated
  USING ((bucket_id = 'store-images'::text) AND public.current_user_is_platform_admin())
  WITH CHECK ((bucket_id = 'store-images'::text) AND public.current_user_is_platform_admin());

DROP POLICY IF EXISTS "Allow authenticated upload to vision-form-logo" ON storage.objects;
CREATE POLICY "Allow authenticated upload to vision-form-logo" ON storage.objects
  FOR INSERT TO public
  WITH CHECK ((auth.role() = 'authenticated'::text) AND (bucket_id = 'vision-form-logo'::text) AND (owner = auth.uid()));

DROP POLICY IF EXISTS "Allow authenticated users to upload to vision-form-logo" ON storage.objects;
CREATE POLICY "Allow authenticated users to upload to vision-form-logo" ON storage.objects
  FOR INSERT TO public
  WITH CHECK ((bucket_id = 'vision-form-logo'::text) AND (auth.role() = 'authenticated'::text));

DROP POLICY IF EXISTS "Allow public read access to templates-images" ON storage.objects;
CREATE POLICY "Allow public read access to templates-images" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'templates-images'::text);

DROP POLICY IF EXISTS "Allow public read access to vision-form-logo" ON storage.objects;
CREATE POLICY "Allow public read access to vision-form-logo" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'vision-form-logo'::text);

DROP POLICY IF EXISTS "Allow public upload to templates-images" ON storage.objects;
CREATE POLICY "Allow public upload to templates-images" ON storage.objects
  FOR INSERT TO public
  WITH CHECK (bucket_id = 'templates-images'::text);

DROP POLICY IF EXISTS "Allow public upload to vision-form-logo 1jqtncf_0" ON storage.objects;
CREATE POLICY "Allow public upload to vision-form-logo 1jqtncf_0" ON storage.objects
  FOR INSERT TO public
  WITH CHECK (bucket_id = 'vision-form-logo'::text);

DROP POLICY IF EXISTS "Anyone can read images" ON storage.objects;
CREATE POLICY "Anyone can read images" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'profile-avatar'::text);

DROP POLICY IF EXISTS "Authenticated upload to templates-images" ON storage.objects;
CREATE POLICY "Authenticated upload to templates-images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'templates-images'::text);

DROP POLICY IF EXISTS "Authenticated users can update images" ON storage.objects;
CREATE POLICY "Authenticated users can update images" ON storage.objects
  FOR UPDATE TO authenticated
  WITH CHECK (bucket_id = 'profile-avatar'::text);

DROP POLICY IF EXISTS "Authenticated users can upload images" ON storage.objects;
CREATE POLICY "Authenticated users can upload images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-avatar'::text);

DROP POLICY IF EXISTS "Authenticated users can upload variant images" ON storage.objects;
CREATE POLICY "Authenticated users can upload variant images" ON storage.objects
  FOR INSERT TO public
  WITH CHECK ((bucket_id = 'variant-images'::text) AND (auth.role() = 'authenticated'::text));

DROP POLICY IF EXISTS "Public Access" ON storage.objects;
CREATE POLICY "Public Access" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'variant-images'::text);

DROP POLICY IF EXISTS "Public Access to Kit Files" ON storage.objects;
CREATE POLICY "Public Access to Kit Files" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'kit-files'::text);

DROP POLICY IF EXISTS "Service Role Can Delete Kit Files" ON storage.objects;
CREATE POLICY "Service Role Can Delete Kit Files" ON storage.objects
  FOR DELETE TO public
  USING ((bucket_id = 'kit-files'::text) AND (auth.role() = 'service_role'::text));

DROP POLICY IF EXISTS "Service Role Can Update Kit Files" ON storage.objects;
CREATE POLICY "Service Role Can Update Kit Files" ON storage.objects
  FOR UPDATE TO public
  USING ((bucket_id = 'kit-files'::text) AND (auth.role() = 'service_role'::text));

DROP POLICY IF EXISTS "Service Role Can Upload Kit Files" ON storage.objects;
CREATE POLICY "Service Role Can Upload Kit Files" ON storage.objects
  FOR INSERT TO public
  WITH CHECK ((bucket_id = 'kit-files'::text) AND (auth.role() = 'service_role'::text));

DROP POLICY IF EXISTS "Store images public read" ON storage.objects;
CREATE POLICY "Store images public read" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'store-images'::text);

DROP POLICY IF EXISTS "Store owners delete store images" ON storage.objects;
CREATE POLICY "Store owners delete store images" ON storage.objects
  FOR DELETE TO authenticated
  USING ((bucket_id = 'store-images'::text) AND public.store_image_path_owned_by_me(name));

DROP POLICY IF EXISTS "Store owners update store images" ON storage.objects;
CREATE POLICY "Store owners update store images" ON storage.objects
  FOR UPDATE TO authenticated
  USING ((bucket_id = 'store-images'::text) AND public.store_image_path_owned_by_me(name))
  WITH CHECK ((bucket_id = 'store-images'::text) AND public.store_image_path_owned_by_me(name));

DROP POLICY IF EXISTS "Store owners upload store images" ON storage.objects;
CREATE POLICY "Store owners upload store images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK ((bucket_id = 'store-images'::text) AND public.store_image_path_owned_by_me(name));

DROP POLICY IF EXISTS "Users Can Read Their Kit Files" ON storage.objects;
CREATE POLICY "Users Can Read Their Kit Files" ON storage.objects
  FOR SELECT TO public
  USING ((bucket_id = 'kit-files'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));

DROP POLICY IF EXISTS "Users can delete their own variant images" ON storage.objects;
CREATE POLICY "Users can delete their own variant images" ON storage.objects
  FOR DELETE TO public
  USING ((bucket_id = 'variant-images'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));

DROP POLICY IF EXISTS "Users can update their own variant images" ON storage.objects;
CREATE POLICY "Users can update their own variant images" ON storage.objects
  FOR UPDATE TO public
  USING ((bucket_id = 'variant-images'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));
