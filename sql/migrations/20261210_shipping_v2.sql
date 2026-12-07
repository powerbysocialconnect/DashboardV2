-- Shipping v2 (commerce parity, Phase 3). Additive; shipping_methods stays as a read-only fallback.
--
-- profiles → zones (countries + optional postcode patterns) → rates
-- Rate kinds: flat | weight | price | free_over | local_delivery | pickup
-- Products can override their profile and carry parcel/customs data (HS code, origin).
-- Storefront reads go through server routes (service role), so these tables have owner/admin RLS only.

BEGIN;

CREATE TABLE IF NOT EXISTS public.shipping_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS shipping_profiles_one_default
  ON public.shipping_profiles (store_id) WHERE is_default;
CREATE INDEX IF NOT EXISTS idx_shipping_profiles_store ON public.shipping_profiles (store_id);

CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.shipping_profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  countries text[] NOT NULL CHECK (cardinality(countries) >= 1),
  postcode_patterns text[] NOT NULL DEFAULT '{}',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shipping_zones_profile ON public.shipping_zones (profile_id);

CREATE TABLE IF NOT EXISTS public.pickup_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  instructions text CHECK (instructions IS NULL OR length(instructions) <= 500),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pickup_locations_store ON public.pickup_locations (store_id);

CREATE TABLE IF NOT EXISTS public.shipping_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES public.shipping_zones(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  kind text NOT NULL CHECK (kind IN ('flat', 'weight', 'price', 'free_over', 'local_delivery', 'pickup')),
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  -- weight rates: kg; price rates: order subtotal. Range is [min_value, max_value).
  min_value numeric(12,3) CHECK (min_value IS NULL OR min_value >= 0),
  max_value numeric(12,3) CHECK (max_value IS NULL OR max_value >= 0),
  free_over_amount numeric(12,2) CHECK (free_over_amount IS NULL OR free_over_amount >= 0),
  estimated_days text CHECK (estimated_days IS NULL OR length(estimated_days) <= 80),
  pickup_location_id uuid REFERENCES public.pickup_locations(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipping_rates_range_check CHECK (min_value IS NULL OR max_value IS NULL OR max_value > min_value),
  CONSTRAINT shipping_rates_free_over_check CHECK (kind <> 'free_over' OR free_over_amount IS NOT NULL),
  CONSTRAINT shipping_rates_free_amount_check CHECK (kind NOT IN ('free_over', 'pickup') OR amount = 0)
);
CREATE INDEX IF NOT EXISTS idx_shipping_rates_zone ON public.shipping_rates (zone_id);

CREATE TABLE IF NOT EXISTS public.parcel_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  length_cm numeric(8,1) NOT NULL CHECK (length_cm > 0),
  width_cm numeric(8,1) NOT NULL CHECK (width_cm > 0),
  height_cm numeric(8,1) NOT NULL CHECK (height_cm > 0),
  weight_kg numeric(8,3) NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS parcel_presets_one_default
  ON public.parcel_presets (store_id) WHERE is_default;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shipping_profile_id uuid REFERENCES public.shipping_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parcel_preset_id uuid REFERENCES public.parcel_presets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hs_code text,
  ADD COLUMN IF NOT EXISTS country_of_origin text;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_hs_code_check;
ALTER TABLE public.products ADD CONSTRAINT products_hs_code_check
  CHECK (hs_code IS NULL OR hs_code ~ '^[0-9]{6,10}$');
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_country_of_origin_check;
ALTER TABLE public.products ADD CONSTRAINT products_country_of_origin_check
  CHECK (country_of_origin IS NULL OR country_of_origin ~ '^[A-Z]{2}$');

-- discounts.free_shipping already exists (baseline); make sure it is not null.
UPDATE public.discounts SET free_shipping = false WHERE free_shipping IS NULL;
ALTER TABLE public.discounts ALTER COLUMN free_shipping SET DEFAULT false;
ALTER TABLE public.discounts ALTER COLUMN free_shipping SET NOT NULL;

-- A product's profile must belong to the product's store.
CREATE OR REPLACE FUNCTION public.products_shipping_profile_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.shipping_profile_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.shipping_profiles sp WHERE sp.id = NEW.shipping_profile_id AND sp.store_id = NEW.store_id
  ) THEN
    RAISE EXCEPTION 'shipping profile belongs to another store' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.parcel_preset_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.parcel_presets pp WHERE pp.id = NEW.parcel_preset_id AND pp.store_id = NEW.store_id
  ) THEN
    RAISE EXCEPTION 'parcel preset belongs to another store' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS products_shipping_profile_guard ON public.products;
CREATE TRIGGER products_shipping_profile_guard
  BEFORE INSERT OR UPDATE OF shipping_profile_id, parcel_preset_id, store_id ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_shipping_profile_guard();

-- A pickup rate's location must belong to the same store as the rate's zone.
CREATE OR REPLACE FUNCTION public.shipping_rates_pickup_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.pickup_location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.shipping_zones z
      JOIN public.shipping_profiles p ON p.id = z.profile_id
      JOIN public.pickup_locations l ON l.store_id = p.store_id
     WHERE z.id = NEW.zone_id AND l.id = NEW.pickup_location_id
  ) THEN
    RAISE EXCEPTION 'pickup location belongs to another store' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS shipping_rates_pickup_guard ON public.shipping_rates;
CREATE TRIGGER shipping_rates_pickup_guard
  BEFORE INSERT OR UPDATE OF pickup_location_id, zone_id ON public.shipping_rates
  FOR EACH ROW EXECUTE FUNCTION public.shipping_rates_pickup_guard();

-- RLS: owner or admin only. -------------------------------------------------------------------
ALTER TABLE public.shipping_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcel_presets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.owns_store(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store_id AND s.owner_id = auth.uid())
         OR public.is_admin();
$$;
REVOKE ALL ON FUNCTION public.owns_store(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owns_store(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS shipping_profiles_owner_all ON public.shipping_profiles;
CREATE POLICY shipping_profiles_owner_all ON public.shipping_profiles FOR ALL TO authenticated
  USING (public.owns_store(store_id)) WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS shipping_zones_owner_all ON public.shipping_zones;
CREATE POLICY shipping_zones_owner_all ON public.shipping_zones FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shipping_profiles p WHERE p.id = profile_id AND public.owns_store(p.store_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.shipping_profiles p WHERE p.id = profile_id AND public.owns_store(p.store_id)));

DROP POLICY IF EXISTS shipping_rates_owner_all ON public.shipping_rates;
CREATE POLICY shipping_rates_owner_all ON public.shipping_rates FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id
     WHERE z.id = zone_id AND public.owns_store(p.store_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id
     WHERE z.id = zone_id AND public.owns_store(p.store_id)));

DROP POLICY IF EXISTS pickup_locations_owner_all ON public.pickup_locations;
CREATE POLICY pickup_locations_owner_all ON public.pickup_locations FOR ALL TO authenticated
  USING (public.owns_store(store_id)) WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS parcel_presets_owner_all ON public.parcel_presets;
CREATE POLICY parcel_presets_owner_all ON public.parcel_presets FOR ALL TO authenticated
  USING (public.owns_store(store_id)) WITH CHECK (public.owns_store(store_id));

REVOKE ALL ON public.shipping_profiles, public.shipping_zones, public.shipping_rates,
              public.pickup_locations, public.parcel_presets FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipping_profiles, public.shipping_zones, public.shipping_rates,
              public.pickup_locations, public.parcel_presets TO authenticated;
GRANT ALL ON public.shipping_profiles, public.shipping_zones, public.shipping_rates,
             public.pickup_locations, public.parcel_presets TO service_role;

-- Back-fill: every store with shipping methods gets the same setup in the new model. --------
-- Today's checkout ships to GB and IE only (ALLOWED_SHIPPING_COUNTRIES), so the zone is {GB, IE}.
DO $$
DECLARE
  s record;
  v_profile uuid;
  v_zone uuid;
BEGIN
  FOR s IN
    SELECT DISTINCT m.store_id
      FROM public.shipping_methods m
     WHERE m.store_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.shipping_profiles p WHERE p.store_id = m.store_id)
  LOOP
    INSERT INTO public.shipping_profiles (store_id, name, is_default)
      VALUES (s.store_id, 'General', true) RETURNING id INTO v_profile;
    INSERT INTO public.shipping_zones (profile_id, name, countries, position)
      VALUES (v_profile, 'UK & Ireland', ARRAY['GB', 'IE'], 0) RETURNING id INTO v_zone;
    INSERT INTO public.shipping_rates (zone_id, name, kind, amount, estimated_days, active, position)
      SELECT v_zone, COALESCE(NULLIF(trim(left(m.name, 80)), ''), 'Shipping'), 'flat', GREATEST(COALESCE(m.rate, 0), 0), left(m.estimated_days, 80),
             COALESCE(m.active, true), COALESCE(m.sort_order, 0)
        FROM public.shipping_methods m
       WHERE m.store_id = s.store_id;
  END LOOP;
END $$;

COMMIT;
