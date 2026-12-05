\set ON_ERROR_STOP on
-- Run with psql as a superuser on a disposable, empty local PostgreSQL database.
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;

CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT NULL::text $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
CREATE TABLE public.profiles (id uuid, is_admin boolean);

CREATE TABLE public.stores (
  id uuid PRIMARY KEY, subdomain text, name text, logo_url text,
  public_status text, public_notice_copy text, billing_status text, is_disabled boolean
);
CREATE TABLE public.store_domains (store_id uuid, domain text, verification_status text, is_primary boolean);
CREATE TABLE public.products (id uuid PRIMARY KEY, store_id uuid);
CREATE TABLE public.product_variants (id uuid PRIMARY KEY, product_id uuid);
CREATE TABLE public.product_option_groups (id uuid PRIMARY KEY, product_id uuid);
CREATE TABLE public.product_option_values (option_group_id uuid);
CREATE TABLE public.product_variant_options (variant_id uuid);
CREATE TABLE public.categories (store_id uuid);
CREATE TABLE public.product_categories (product_id uuid);
CREATE TABLE public.store_pages (store_id uuid, is_published boolean);
CREATE TABLE public.shipping_methods (store_id uuid, active boolean);

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_pages ENABLE ROW LEVEL SECURITY;

-- Representative production grants. Anon lacks a table-wide stores SELECT.
GRANT SELECT (id, subdomain, name, logo_url, public_status, public_notice_copy, is_disabled)
  ON public.stores TO anon;
GRANT SELECT ON public.stores TO authenticated;
GRANT SELECT ON public.products, public.product_variants, public.categories, public.store_pages
  TO anon, authenticated;

\ir ../sql/migrations/20261204_b1_store_disable_close_gate.sql
\ir ../sql/migrations/20261206_storefront_access_mode.sql
\ir ../sql/migrations/20261206_storefront_access_mode.sql

INSERT INTO public.stores (id, subdomain, name, public_status, billing_status, is_disabled, access_mode, storefront_password_version)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'open-shop', 'Open store', 'active', 'active', false, 'public', 0),
  ('00000000-0000-4000-8000-000000000002', 'private-shop', 'Private store', 'paused_checkout', 'active', false, 'password', 3);
INSERT INTO public.store_domains VALUES ('00000000-0000-4000-8000-000000000002', 'private.example.test', 'verified', true);
INSERT INTO public.products SELECT id, id FROM public.stores;
INSERT INTO public.product_variants SELECT id, id FROM public.products;
INSERT INTO public.categories SELECT id FROM public.stores;
INSERT INTO public.store_pages SELECT id, true FROM public.stores;
INSERT INTO public.store_access_secrets (store_id, password_hash)
VALUES ('00000000-0000-4000-8000-000000000002', 'test-fixture-hash');

SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT NOT has_column_privilege('stores', 'access_mode', 'SELECT'), 'anon has private column grant';
  BEGIN
    PERFORM password_hash FROM public.store_access_secrets;
    RAISE EXCEPTION 'anon could read the hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  ASSERT (SELECT array_agg(subdomain) FROM public.stores) = ARRAY['open-shop'], 'store RLS';
  ASSERT (SELECT array_agg(id::text) FROM public.products) = ARRAY['00000000-0000-4000-8000-000000000001'], 'product RLS';
  ASSERT (SELECT array_agg(product_id::text) FROM public.product_variants) = ARRAY['00000000-0000-4000-8000-000000000001'], 'variant RLS';
  ASSERT (SELECT array_agg(store_id::text) FROM public.categories) = ARRAY['00000000-0000-4000-8000-000000000001'], 'category RLS';
  ASSERT (SELECT array_agg(store_id::text) FROM public.store_pages) = ARRAY['00000000-0000-4000-8000-000000000001'], 'page RLS';
  ASSERT NOT EXISTS (SELECT FROM public.resolve_store_host('private-shop.localhost')), 'public host lookup exposes password store';
  ASSERT EXISTS (SELECT FROM public.resolve_store_host('open-shop.localhost')), 'public host lookup regression';
  ASSERT EXISTS (SELECT FROM public.resolve_store_gate('private.example.test')
    WHERE effective_state = 'password_locked' AND storefront_password_version = 3), 'custom host gate/version';
  ASSERT EXISTS (SELECT FROM public.resolve_store_gate('private-shop.localhost')
    WHERE effective_state = 'password_locked' AND storefront_password_version = 3), 'subdomain gate/version';
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM password_hash FROM public.store_access_secrets;
    RAISE EXCEPTION 'authenticated could read the hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  ASSERT NOT EXISTS (SELECT FROM public.products WHERE store_id = '00000000-0000-4000-8000-000000000002'),
    'signed-in non-owner could read a locked product';
END $$;
RESET ROLE;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  ASSERT EXISTS (SELECT FROM public.store_access_secrets WHERE password_hash = 'test-fixture-hash'), 'service role cannot read hash';
END $$;
RESET ROLE;

UPDATE public.stores SET storefront_password_version = 4 WHERE subdomain = 'private-shop';
SET LOCAL ROLE anon;
DO $$
BEGIN
  ASSERT EXISTS (SELECT FROM public.resolve_store_gate('private-shop.localhost')
    WHERE effective_state = 'password_locked' AND storefront_password_version = 4), 'rotated version unavailable';
  ASSERT public.store_effective_state('trashed', 'suspended', true, 'password') = 'trashed';
  ASSERT public.store_effective_state('active', 'suspended', true, 'password') = 'suspended_unpaid';
  ASSERT public.store_effective_state('active', 'active', true, 'password') = 'disabled';
  ASSERT public.store_effective_state('paused_full', 'active', false, 'password') = 'paused_full';
  ASSERT public.store_effective_state('paused_checkout', 'active', false, 'public') = 'paused_checkout';
END $$;
RESET ROLE;
ROLLBACK;
