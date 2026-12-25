-- PixeoCommerce Bookings Core Schema & Atomic RPCs (Additive Migration)
-- Tested on PGlite (db:dryrun) and pixeocommerce-test only.

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1. booking_settings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_settings (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'Europe/London',
  currency text NOT NULL DEFAULT 'GBP' CHECK (currency ~ '^[A-Z]{3}$'),
  min_notice_mins integer NOT NULL DEFAULT 120 CHECK (min_notice_mins >= 0),
  max_advance_days integer NOT NULL DEFAULT 60 CHECK (max_advance_days BETWEEN 1 AND 365),
  slot_step_mins integer NOT NULL DEFAULT 15 CHECK (slot_step_mins IN (5, 10, 15, 20, 30, 60)),
  approval_mode text NOT NULL DEFAULT 'instant' CHECK (approval_mode IN ('instant', 'manual')),
  approval_expiry_hours integer NOT NULL DEFAULT 48 CHECK (approval_expiry_hours BETWEEN 1 AND 168),
  cancel_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (cancel_cutoff_hours >= 0),
  reschedule_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (reschedule_cutoff_hours >= 0 AND reschedule_cutoff_hours >= cancel_cutoff_hours),
  deposit_type text NOT NULL DEFAULT 'none' CHECK (deposit_type IN ('none', 'fixed', 'percent', 'full')),
  deposit_value integer NOT NULL DEFAULT 0 CHECK (deposit_value >= 0),
  hold_duration_mins integer NOT NULL DEFAULT 35 CHECK (hold_duration_mins BETWEEN 35 AND 60),
  reminder_hours_before integer DEFAULT 24 CHECK (reminder_hours_before IS NULL OR reminder_hours_before BETWEEN 1 AND 168),
  policy_text text NOT NULL DEFAULT '',
  booking_page_intro text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_settings_deposit_value_valid CHECK (
    (deposit_type = 'percent' AND deposit_value BETWEEN 1 AND 100)
    OR (deposit_type = 'fixed' AND deposit_value >= 50)
    OR (deposit_type IN ('none', 'full') AND deposit_value = 0)
  )
);

-- ---------------------------------------------------------------------------
-- 2. booking_business_hours
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_closed boolean NOT NULL DEFAULT false,
  open_minute smallint CHECK (open_minute BETWEEN 0 AND 1439),
  close_minute smallint CHECK (close_minute BETWEEN 1 AND 1440),
  UNIQUE (store_id, day_of_week),
  CONSTRAINT booking_business_hours_valid CHECK (
    is_closed = true
    OR (open_minute IS NOT NULL AND close_minute IS NOT NULL AND close_minute > open_minute)
  )
);

-- ---------------------------------------------------------------------------
-- 3. booking_business_closures
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_business_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  closure_date date NOT NULL,
  reason text NOT NULL DEFAULT '',
  UNIQUE (store_id, closure_date)
);

-- ---------------------------------------------------------------------------
-- 4. booking_service_categories
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id)
);

-- ---------------------------------------------------------------------------
-- 5. booking_services
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  category_id uuid,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_url text,
  duration_mins integer NOT NULL CHECK (duration_mins BETWEEN 5 AND 720),
  price_type text NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'from', 'free')),
  price_minor integer NOT NULL DEFAULT 0 CHECK (price_minor >= 0 AND (price_type <> 'free' OR price_minor = 0)),
  buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins BETWEEN 0 AND 180),
  buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins BETWEEN 0 AND 180),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id),
  FOREIGN KEY (store_id, category_id)
    REFERENCES public.booking_service_categories(store_id, id)
    ON DELETE SET NULL (category_id)
);

-- ---------------------------------------------------------------------------
-- 6. booking_service_addons
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_service_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  service_id uuid NOT NULL,
  name text NOT NULL,
  extra_duration_mins integer NOT NULL DEFAULT 0 CHECK (extra_duration_mins BETWEEN 0 AND 360),
  extra_price_minor integer NOT NULL DEFAULT 0 CHECK (extra_price_minor >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (store_id, id),
  FOREIGN KEY (store_id, service_id)
    REFERENCES public.booking_services(store_id, id)
    ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 7. booking_staff
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  avatar_url text,
  email text,
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id)
);

-- ---------------------------------------------------------------------------
-- 8. booking_staff_services
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_staff_services (
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  service_id uuid NOT NULL,
  price_minor_override integer CHECK (price_minor_override IS NULL OR price_minor_override >= 0),
  duration_mins_override integer CHECK (duration_mins_override IS NULL OR duration_mins_override BETWEEN 5 AND 720),
  PRIMARY KEY (staff_id, service_id),
  FOREIGN KEY (store_id, staff_id)
    REFERENCES public.booking_staff(store_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (store_id, service_id)
    REFERENCES public.booking_services(store_id, id)
    ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- 9. booking_staff_hours
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_staff_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
  end_minute smallint NOT NULL CHECK (end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute),
  FOREIGN KEY (store_id, staff_id)
    REFERENCES public.booking_staff(store_id, id)
    ON DELETE CASCADE,
  CONSTRAINT booking_staff_hours_no_overlap
    EXCLUDE USING gist (
      staff_id WITH =,
      day_of_week WITH =,
      int4range(start_minute::integer, end_minute::integer, '[)') WITH &&
    )
);

-- ---------------------------------------------------------------------------
-- 10. booking_staff_overrides
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_staff_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  override_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('day_off', 'extra_hours')),
  start_minute smallint CHECK (start_minute BETWEEN 0 AND 1439),
  end_minute smallint CHECK (end_minute BETWEEN 1 AND 1440),
  note text NOT NULL DEFAULT '',
  FOREIGN KEY (store_id, staff_id)
    REFERENCES public.booking_staff(store_id, id)
    ON DELETE CASCADE,
  CONSTRAINT booking_staff_overrides_valid CHECK (
    (kind = 'day_off' AND start_minute IS NULL AND end_minute IS NULL)
    OR (kind = 'extra_hours' AND start_minute IS NOT NULL AND end_minute IS NOT NULL AND end_minute > start_minute)
  )
);

-- ---------------------------------------------------------------------------
-- 11. booking_time_blocks
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_time_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  title text NOT NULL DEFAULT 'Blocked',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, staff_id)
    REFERENCES public.booking_staff(store_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS booking_time_blocks_staff_range_idx
  ON public.booking_time_blocks (staff_id, starts_at, ends_at);

-- ---------------------------------------------------------------------------
-- 12. booking_clients
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  email text,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  private_notes text NOT NULL DEFAULT '',
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  anonymised_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_clients_store_email_uidx
  ON public.booking_clients (store_id, lower(email))
  WHERE email IS NOT NULL AND anonymised_at IS NULL;

-- ---------------------------------------------------------------------------
-- 13. bookings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  reference text NOT NULL,
  client_id uuid,
  staff_id uuid NOT NULL,
  service_id uuid,
  requested_any_staff boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'online' CHECK (source IN ('online', 'phone', 'walk_in')),

  original_starts_at timestamptz NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins >= 0),
  buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins >= 0),
  occupied_range tstzrange NOT NULL,
  timezone_snapshot text NOT NULL,
  ics_sequence integer NOT NULL DEFAULT 0,

  service_name_snapshot text NOT NULL,
  service_price_type_snapshot text NOT NULL DEFAULT 'fixed' CHECK (service_price_type_snapshot IN ('fixed', 'from', 'free')),
  service_price_minor_snapshot integer NOT NULL DEFAULT 0 CHECK (service_price_minor_snapshot >= 0),
  service_duration_mins_snapshot integer NOT NULL CHECK (service_duration_mins_snapshot > 0),
  addons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  staff_name_snapshot text NOT NULL,
  client_name_snapshot text NOT NULL,
  client_email_snapshot text,
  client_phone_snapshot text NOT NULL DEFAULT '',
  policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,

  currency text NOT NULL DEFAULT 'GBP' CHECK (currency ~ '^[A-Z]{3}$'),
  total_price_minor integer NOT NULL DEFAULT 0 CHECK (total_price_minor >= 0),
  deposit_amount_minor integer NOT NULL DEFAULT 0 CHECK (deposit_amount_minor >= 0),
  paid_amount_minor integer NOT NULL DEFAULT 0 CHECK (paid_amount_minor >= 0),
  refunded_amount_minor integer NOT NULL DEFAULT 0 CHECK (refunded_amount_minor >= 0),

  status text NOT NULL CHECK (status IN (
    'held', 'pending_approval', 'confirmed', 'arrived', 'completed', 'no_show', 'cancelled', 'expired'
  )),
  payment_status text NOT NULL DEFAULT 'none' CHECK (payment_status IN (
    'none', 'unpaid', 'paid', 'partially_refunded', 'refunded', 'late_payment_refunded'
  )),
  hold_expires_at timestamptz,
  approval_expires_at timestamptz,
  created_ip_hash text,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by text CHECK (cancelled_by IS NULL OR cancelled_by IN ('client', 'owner', 'system')),
  cancellation_reason text NOT NULL DEFAULT '',
  client_notes text NOT NULL DEFAULT '',
  private_notes text NOT NULL DEFAULT '',

  manage_token_version integer NOT NULL DEFAULT 1,
  manage_token_hash text UNIQUE,
  manage_token_expires_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (store_id, reference),
  UNIQUE (store_id, id),
  FOREIGN KEY (store_id, client_id)
    REFERENCES public.booking_clients(store_id, id)
    ON DELETE SET NULL (client_id),
  FOREIGN KEY (store_id, staff_id)
    REFERENCES public.booking_staff(store_id, id)
    ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (store_id, service_id)
    REFERENCES public.booking_services(store_id, id)
    ON DELETE SET NULL (service_id)
);

CREATE OR REPLACE FUNCTION public.bookings_maintain_occupied_range()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  NEW.occupied_range := tstzrange(
    NEW.starts_at - (NEW.buffer_before_mins * interval '1 minute'),
    NEW.ends_at + (NEW.buffer_after_mins * interval '1 minute'),
    '[)'
  );
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_maintain_occupied_range ON public.bookings;
CREATE TRIGGER trg_bookings_maintain_occupied_range
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.bookings_maintain_occupied_range();

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_no_staff_overlap;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_staff_overlap
  EXCLUDE USING gist (
    staff_id WITH =,
    occupied_range WITH &&
  )
  WHERE (status IN ('held', 'pending_approval', 'confirmed', 'arrived'));

CREATE INDEX IF NOT EXISTS bookings_store_starts_idx
  ON public.bookings (store_id, starts_at);

CREATE INDEX IF NOT EXISTS bookings_staff_active_idx
  ON public.bookings (staff_id, starts_at)
  WHERE status IN ('held', 'pending_approval', 'confirmed', 'arrived');

CREATE INDEX IF NOT EXISTS bookings_held_ip_idx
  ON public.bookings (store_id, created_ip_hash)
  WHERE status = 'held' AND created_ip_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS bookings_held_email_idx
  ON public.bookings (store_id, lower(client_email_snapshot))
  WHERE status = 'held' AND client_email_snapshot IS NOT NULL;

CREATE INDEX IF NOT EXISTS bookings_payment_intent_idx
  ON public.bookings (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 14. booking_refunds
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  kind text NOT NULL CHECK (kind IN (
    'client_cancel', 'owner_cancel', 'owner_decline', 'approval_expired', 'late_payment_auto', 'owner_manual'
  )),
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  retryable boolean NOT NULL DEFAULT false,
  stripe_refund_id text UNIQUE,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, booking_id)
    REFERENCES public.bookings(store_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS booking_refunds_booking_idx
  ON public.booking_refunds (booking_id, status);

-- ---------------------------------------------------------------------------
-- 15. booking_events
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL,
  event_type text NOT NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('visitor', 'owner', 'system', 'stripe')),
  actor_id uuid,
  from_status text,
  to_status text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (store_id, booking_id)
    REFERENCES public.bookings(store_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS booking_events_booking_idx
  ON public.booking_events (booking_id, created_at);

-- ---------------------------------------------------------------------------
-- 16. booking_notifications
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL,
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms')),
  notification_type text NOT NULL,
  dedup_key text NOT NULL,
  recipient text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  retryable boolean NOT NULL DEFAULT false,
  attempts integer NOT NULL DEFAULT 0,
  lease_until timestamptz,
  next_retry_at timestamptz,
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, channel, notification_type, dedup_key),
  FOREIGN KEY (store_id, booking_id)
    REFERENCES public.bookings(store_id, id)
    ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Row-Level Security: deny all anon & authenticated access on every table
-- ---------------------------------------------------------------------------
ALTER TABLE public.booking_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_business_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_service_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_staff_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_staff_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_staff_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_time_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_notifications ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Atomic SECURITY DEFINER RPCs (service_role only)
-- ---------------------------------------------------------------------------

-- Helper: sweep expired holds for a staff member inside an existing lock
CREATE OR REPLACE FUNCTION public.booking_sweep_expired_holds_for_staff(p_staff_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  WITH expired AS (
    UPDATE public.bookings
    SET status = 'expired', updated_at = now()
    WHERE staff_id = p_staff_id
      AND status = 'held'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at <= now()
    RETURNING id, store_id
  ),
  logged AS (
    INSERT INTO public.booking_events (store_id, booking_id, event_type, actor_type, from_status, to_status, metadata)
    SELECT store_id, id, 'hold_expired', 'system', 'held', 'expired', '{}'::jsonb
    FROM expired
  )
  SELECT count(*) INTO v_count FROM expired;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.booking_sweep_expired_holds_for_staff(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_sweep_expired_holds_for_staff(uuid) TO service_role;

-- 1. create_booking_atomic
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_id uuid,
  p_store_id uuid,
  p_reference text,
  p_client_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_requested_any_staff boolean,
  p_source text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_buffer_before_mins integer,
  p_buffer_after_mins integer,
  p_timezone_snapshot text,
  p_service_name_snapshot text,
  p_service_price_type_snapshot text,
  p_service_price_minor_snapshot integer,
  p_service_duration_mins_snapshot integer,
  p_addons_snapshot jsonb,
  p_staff_name_snapshot text,
  p_client_name_snapshot text,
  p_client_email_snapshot text,
  p_client_phone_snapshot text,
  p_policy_snapshot jsonb,
  p_currency text,
  p_total_price_minor integer,
  p_deposit_amount_minor integer,
  p_status text,
  p_payment_status text,
  p_hold_expires_at timestamptz,
  p_approval_expires_at timestamptz,
  p_created_ip_hash text,
  p_client_notes text,
  p_private_notes text,
  p_manage_token_hash text,
  p_manage_token_expires_at timestamptz,
  p_actor_type text,
  p_actor_id uuid,
  p_check_time_blocks boolean DEFAULT true,
  p_enforce_hold_caps boolean DEFAULT true
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_range tstzrange;
  v_ip_holds integer;
  v_email_holds integer;
  v_row public.bookings;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(p_staff_id);

  v_range := tstzrange(
    p_starts_at - (p_buffer_before_mins * interval '1 minute'),
    p_ends_at + (p_buffer_after_mins * interval '1 minute'),
    '[)'
  );

  IF p_enforce_hold_caps AND p_status = 'held' THEN
    IF p_created_ip_hash IS NOT NULL THEN
      SELECT count(*) INTO v_ip_holds
      FROM public.bookings
      WHERE store_id = p_store_id
        AND status = 'held'
        AND hold_expires_at > now()
        AND created_ip_hash = p_created_ip_hash;
      IF v_ip_holds >= 2 THEN
        RAISE EXCEPTION 'HOLD_LIMIT_REACHED' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF p_client_email_snapshot IS NOT NULL THEN
      SELECT count(*) INTO v_email_holds
      FROM public.bookings
      WHERE store_id = p_store_id
        AND status = 'held'
        AND hold_expires_at > now()
        AND lower(client_email_snapshot) = lower(p_client_email_snapshot);
      IF v_email_holds >= 2 THEN
        RAISE EXCEPTION 'HOLD_LIMIT_REACHED' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  IF p_check_time_blocks THEN
    IF EXISTS (
      SELECT 1 FROM public.booking_time_blocks
      WHERE store_id = p_store_id
        AND staff_id = p_staff_id
        AND tstzrange(starts_at, ends_at, '[)') && v_range
    ) THEN
      RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE = '23P01';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, store_id, reference, client_id, staff_id, service_id,
    requested_any_staff, source,
    original_starts_at, starts_at, ends_at,
    buffer_before_mins, buffer_after_mins, occupied_range, timezone_snapshot,
    service_name_snapshot, service_price_type_snapshot, service_price_minor_snapshot,
    service_duration_mins_snapshot, addons_snapshot, staff_name_snapshot,
    client_name_snapshot, client_email_snapshot, client_phone_snapshot, policy_snapshot,
    currency, total_price_minor, deposit_amount_minor,
    status, payment_status, hold_expires_at, approval_expires_at,
    created_ip_hash, client_notes, private_notes,
    manage_token_hash, manage_token_expires_at
  )
  VALUES (
    COALESCE(p_id, gen_random_uuid()), p_store_id, p_reference, p_client_id, p_staff_id, p_service_id,
    p_requested_any_staff, p_source,
    p_starts_at, p_starts_at, p_ends_at,
    p_buffer_before_mins, p_buffer_after_mins, v_range, p_timezone_snapshot,
    p_service_name_snapshot, p_service_price_type_snapshot, p_service_price_minor_snapshot,
    p_service_duration_mins_snapshot, COALESCE(p_addons_snapshot, '[]'::jsonb), p_staff_name_snapshot,
    p_client_name_snapshot, p_client_email_snapshot, COALESCE(p_client_phone_snapshot, ''), COALESCE(p_policy_snapshot, '{}'::jsonb),
    p_currency, p_total_price_minor, p_deposit_amount_minor,
    p_status, p_payment_status, p_hold_expires_at, p_approval_expires_at,
    p_created_ip_hash, COALESCE(p_client_notes, ''), COALESCE(p_private_notes, ''),
    p_manage_token_hash, p_manage_token_expires_at
  )
  RETURNING * INTO v_row;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, actor_id, from_status, to_status, metadata
  )
  VALUES (
    p_store_id, v_row.id, 'created', p_actor_type, p_actor_id, NULL, v_row.status,
    jsonb_build_object('source', p_source, 'requested_any_staff', p_requested_any_staff)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_atomic(
  uuid, uuid, text, uuid, uuid, uuid, boolean, text, timestamptz, timestamptz,
  integer, integer, text, text, text, integer, integer, jsonb, text, text, text, text,
  jsonb, text, integer, integer, text, text, timestamptz, timestamptz, text, text, text,
  text, timestamptz, text, uuid, boolean, boolean
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(
  uuid, uuid, text, uuid, uuid, uuid, boolean, text, timestamptz, timestamptz,
  integer, integer, text, text, text, integer, integer, jsonb, text, text, text, text,
  jsonb, text, integer, integer, text, text, timestamptz, timestamptz, text, text, text,
  text, timestamptz, text, uuid, boolean, boolean
) TO service_role;

-- 2. reschedule_booking_atomic
CREATE OR REPLACE FUNCTION public.reschedule_booking_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_new_staff_id uuid,
  p_new_staff_name text,
  p_new_starts_at timestamptz,
  p_new_ends_at timestamptz,
  p_actor_type text,
  p_actor_id uuid,
  p_check_time_blocks boolean DEFAULT true
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_lock_a uuid;
  v_lock_b uuid;
  v_range tstzrange;
  v_row public.bookings;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_cur.status NOT IN ('pending_approval', 'confirmed', 'arrived') THEN
    RAISE EXCEPTION 'BOOKING_NOT_RESCHEDULABLE' USING ERRCODE = 'P0001';
  END IF;

  IF v_cur.staff_id = p_new_staff_id THEN
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_cur.staff_id::text));
    PERFORM public.booking_sweep_expired_holds_for_staff(v_cur.staff_id);
  ELSE
    v_lock_a := LEAST(v_cur.staff_id, p_new_staff_id);
    v_lock_b := GREATEST(v_cur.staff_id, p_new_staff_id);
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_lock_a::text));
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_lock_b::text));
    PERFORM public.booking_sweep_expired_holds_for_staff(v_lock_a);
    PERFORM public.booking_sweep_expired_holds_for_staff(v_lock_b);
  END IF;

  -- Re-read under lock
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF v_cur.status NOT IN ('pending_approval', 'confirmed', 'arrived') THEN
    RAISE EXCEPTION 'BOOKING_NOT_RESCHEDULABLE' USING ERRCODE = 'P0001';
  END IF;

  v_range := tstzrange(
    p_new_starts_at - (v_cur.buffer_before_mins * interval '1 minute'),
    p_new_ends_at + (v_cur.buffer_after_mins * interval '1 minute'),
    '[)'
  );

  IF p_check_time_blocks THEN
    IF EXISTS (
      SELECT 1 FROM public.booking_time_blocks
      WHERE store_id = p_store_id
        AND staff_id = p_new_staff_id
        AND tstzrange(starts_at, ends_at, '[)') && v_range
    ) THEN
      RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE = '23P01';
    END IF;
  END IF;

  UPDATE public.bookings
  SET staff_id = p_new_staff_id,
      staff_name_snapshot = p_new_staff_name,
      starts_at = p_new_starts_at,
      ends_at = p_new_ends_at,
      original_starts_at = CASE WHEN p_actor_type = 'owner' THEN p_new_starts_at ELSE original_starts_at END,
      ics_sequence = ics_sequence + 1,
      manage_token_expires_at = GREATEST(COALESCE(manage_token_expires_at, p_new_ends_at + interval '30 days'), p_new_ends_at + interval '30 days')
  WHERE store_id = p_store_id AND id = p_booking_id
  RETURNING * INTO v_row;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, actor_id, from_status, to_status, metadata
  )
  VALUES (
    p_store_id, p_booking_id, 'rescheduled', p_actor_type, p_actor_id, v_cur.status, v_row.status,
    jsonb_build_object(
      'from_starts_at', v_cur.starts_at,
      'to_starts_at', p_new_starts_at,
      'from_staff_id', v_cur.staff_id,
      'to_staff_id', p_new_staff_id
    )
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_booking_atomic(uuid, uuid, uuid, text, timestamptz, timestamptz, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_atomic(uuid, uuid, uuid, text, timestamptz, timestamptz, text, uuid, boolean) TO service_role;

-- 3. reopen_booking_atomic (undo completed / no_show back to confirmed)
CREATE OR REPLACE FUNCTION public.reopen_booking_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_actor_id uuid
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_row public.bookings;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_cur.staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(v_cur.staff_id);

  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF v_cur.status NOT IN ('completed', 'no_show') THEN
    RAISE EXCEPTION 'BOOKING_NOT_REOPENABLE' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.booking_time_blocks
    WHERE store_id = p_store_id
      AND staff_id = v_cur.staff_id
      AND tstzrange(starts_at, ends_at, '[)') && v_cur.occupied_range
  ) THEN
    RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE = '23P01';
  END IF;

  UPDATE public.bookings
  SET status = 'confirmed'
  WHERE store_id = p_store_id AND id = p_booking_id
  RETURNING * INTO v_row;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, actor_id, from_status, to_status, metadata
  )
  VALUES (
    p_store_id, p_booking_id, 'reopened', 'owner', p_actor_id, v_cur.status, 'confirmed', '{}'::jsonb
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.reopen_booking_atomic(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_booking_atomic(uuid, uuid, uuid) TO service_role;

-- 4. create_time_block_atomic & update_time_block_atomic
CREATE OR REPLACE FUNCTION public.create_time_block_atomic(
  p_store_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_title text,
  p_created_by uuid
)
RETURNS public.booking_time_blocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_row public.booking_time_blocks;
BEGIN
  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(p_staff_id);

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE store_id = p_store_id
      AND staff_id = p_staff_id
      AND status IN ('held', 'pending_approval', 'confirmed', 'arrived')
      AND occupied_range && tstzrange(p_starts_at, p_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'TIME_BLOCK_CONFLICT' USING ERRCODE = '23P01';
  END IF;

  INSERT INTO public.booking_time_blocks (store_id, staff_id, starts_at, ends_at, title, created_by)
  VALUES (p_store_id, p_staff_id, p_starts_at, p_ends_at, COALESCE(NULLIF(trim(p_title), ''), 'Blocked'), p_created_by)
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.create_time_block_atomic(uuid, uuid, timestamptz, timestamptz, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_time_block_atomic(uuid, uuid, timestamptz, timestamptz, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.update_time_block_atomic(
  p_store_id uuid,
  p_block_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_title text
)
RETURNS public.booking_time_blocks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.booking_time_blocks;
  v_lock_a uuid;
  v_lock_b uuid;
  v_row public.booking_time_blocks;
BEGIN
  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_cur
  FROM public.booking_time_blocks
  WHERE store_id = p_store_id AND id = p_block_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TIME_BLOCK_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_cur.staff_id = p_staff_id THEN
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text));
    PERFORM public.booking_sweep_expired_holds_for_staff(p_staff_id);
  ELSE
    v_lock_a := LEAST(v_cur.staff_id, p_staff_id);
    v_lock_b := GREATEST(v_cur.staff_id, p_staff_id);
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_lock_a::text));
    PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_lock_b::text));
    PERFORM public.booking_sweep_expired_holds_for_staff(v_lock_a);
    PERFORM public.booking_sweep_expired_holds_for_staff(v_lock_b);
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE store_id = p_store_id
      AND staff_id = p_staff_id
      AND status IN ('held', 'pending_approval', 'confirmed', 'arrived')
      AND occupied_range && tstzrange(p_starts_at, p_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'TIME_BLOCK_CONFLICT' USING ERRCODE = '23P01';
  END IF;

  UPDATE public.booking_time_blocks
  SET staff_id = p_staff_id,
      starts_at = p_starts_at,
      ends_at = p_ends_at,
      title = COALESCE(NULLIF(trim(p_title), ''), title)
  WHERE store_id = p_store_id AND id = p_block_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.update_time_block_atomic(uuid, uuid, uuid, timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_time_block_atomic(uuid, uuid, uuid, timestamptz, timestamptz, text) TO service_role;

-- 5. record_booking_payment_atomic (Sage note #1: paid_at + paid_amount_minor + late refund row in one txn)
CREATE OR REPLACE FUNCTION public.record_booking_payment_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_paid_amount_minor integer,
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_approval_mode text,
  p_approval_expiry_hours integer
)
RETURNS TABLE (
  outcome text,
  booking_status text,
  payment_status text,
  refund_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_target_status text;
  v_approval_expires timestamptz;
  v_refund_id uuid;
  v_blocked boolean;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_cur.staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(v_cur.staff_id);

  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  -- Idempotent no-op if payment was already recorded
  IF v_cur.paid_at IS NOT NULL THEN
    RETURN QUERY SELECT 'already_recorded'::text, v_cur.status, v_cur.payment_status, NULL::uuid;
    RETURN;
  END IF;

  v_target_status := CASE WHEN p_approval_mode = 'manual' THEN 'pending_approval' ELSE 'confirmed' END;
  v_approval_expires := CASE
    WHEN v_target_status = 'pending_approval'
    THEN LEAST(now() + (GREATEST(1, COALESCE(p_approval_expiry_hours, 48)) * interval '1 hour'), v_cur.starts_at)
    ELSE NULL
  END;

  -- Case A: Cancelled booking -> NEVER revive; record payment + insert late refund row in ONE transaction
  IF v_cur.status = 'cancelled' THEN
    UPDATE public.bookings
    SET paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id),
        payment_status = 'paid'
    WHERE id = v_cur.id;

    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status
    )
    VALUES (
      p_store_id, v_cur.id, p_paid_amount_minor, 'late_payment_auto',
      'Payment received after booking was cancelled', 'pending'
    )
    RETURNING id INTO v_refund_id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'late_payment_on_cancelled', 'stripe', 'cancelled', 'cancelled',
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor, 'refund_id', v_refund_id)
    );

    RETURN QUERY SELECT 'needs_late_refund'::text, 'cancelled'::text, 'paid'::text, v_refund_id;
    RETURN;
  END IF;

  -- Case B: Live hold (hold_expires_at > now())
  IF v_cur.status = 'held' AND (v_cur.hold_expires_at IS NULL OR v_cur.hold_expires_at > now()) THEN
    UPDATE public.bookings
    SET status = v_target_status,
        payment_status = 'paid',
        paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        hold_expires_at = NULL,
        approval_expires_at = v_approval_expires,
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
    WHERE id = v_cur.id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'payment_confirmed', 'stripe', 'held', v_target_status,
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor)
    );

    RETURN QUERY SELECT v_target_status, v_target_status, 'paid'::text, NULL::uuid;
    RETURN;
  END IF;

  -- Case C: Expired or stale hold -> attempt atomic rebook; if taken/blocked, record payment + late refund row in ONE transaction
  IF v_cur.status IN ('expired', 'held') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.booking_time_blocks
      WHERE store_id = p_store_id
        AND staff_id = v_cur.staff_id
        AND tstzrange(starts_at, ends_at, '[)') && v_cur.occupied_range
    ) INTO v_blocked;

    IF NOT v_blocked THEN
      BEGIN
        UPDATE public.bookings
        SET status = v_target_status,
            payment_status = 'paid',
            paid_amount_minor = p_paid_amount_minor,
            paid_at = now(),
            hold_expires_at = NULL,
            approval_expires_at = v_approval_expires,
            stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
            stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
        WHERE id = v_cur.id;

        INSERT INTO public.booking_events (
          store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
        )
        VALUES (
          p_store_id, v_cur.id, 'late_payment_rebooked', 'stripe', v_cur.status, v_target_status,
          jsonb_build_object('paid_amount_minor', p_paid_amount_minor)
        );

        RETURN QUERY SELECT ('rebooked_' || v_target_status)::text, v_target_status, 'paid'::text, NULL::uuid;
        RETURN;
      EXCEPTION WHEN exclusion_violation THEN
        v_blocked := true;
      END;
    END IF;

    -- Slot is no longer free: record payment + insert late refund row in ONE transaction
    UPDATE public.bookings
    SET status = 'expired',
        paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id),
        payment_status = 'paid'
    WHERE id = v_cur.id;

    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status
    )
    VALUES (
      p_store_id, v_cur.id, p_paid_amount_minor, 'late_payment_auto',
      'Payment received after hold expired and slot was taken', 'pending'
    )
    RETURNING id INTO v_refund_id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'late_payment_slot_taken', 'stripe', v_cur.status, 'expired',
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor, 'refund_id', v_refund_id)
    );

    RETURN QUERY SELECT 'needs_late_refund'::text, 'expired'::text, 'paid'::text, v_refund_id;
    RETURN;
  END IF;

  -- Any other status (already confirmed/completed/etc without paid_at): record payment idempotently
  UPDATE public.bookings
  SET paid_amount_minor = p_paid_amount_minor,
      paid_at = now(),
      payment_status = 'paid',
      stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
      stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
  WHERE id = v_cur.id;

  RETURN QUERY SELECT v_cur.status, v_cur.status, 'paid'::text, NULL::uuid;
END;
$$;

REVOKE ALL ON FUNCTION public.record_booking_payment_atomic(uuid, uuid, integer, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_booking_payment_atomic(uuid, uuid, integer, text, text, text, integer) TO service_role;

-- 6. create_booking_refund_atomic (Sage note #2: only count pending, succeeded, or retryable failed rows)
CREATE OR REPLACE FUNCTION public.create_booking_refund_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_amount_minor integer,
  p_kind text,
  p_reason text,
  p_created_by uuid DEFAULT NULL
)
RETURNS public.booking_refunds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_booking public.bookings;
  v_committed integer;
  v_row public.booking_refunds;
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(SUM(amount_minor), 0) INTO v_committed
  FROM public.booking_refunds
  WHERE booking_id = p_booking_id
    AND (
      status IN ('pending', 'succeeded')
      OR (status = 'failed' AND retryable = true)
    );

  IF v_committed + p_amount_minor > v_booking.paid_amount_minor THEN
    RAISE EXCEPTION 'REFUND_EXCEEDS_PAID' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.booking_refunds (
    store_id, booking_id, amount_minor, kind, reason, status, created_by
  )
  VALUES (
    p_store_id, p_booking_id, p_amount_minor, p_kind, COALESCE(p_reason, ''), 'pending', p_created_by
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.create_booking_refund_atomic(uuid, uuid, integer, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_booking_refund_atomic(uuid, uuid, integer, text, text, uuid) TO service_role;

-- 7. claim_booking_notification (exact-once + retryable lease)
CREATE OR REPLACE FUNCTION public.claim_booking_notification(
  p_store_id uuid,
  p_booking_id uuid,
  p_channel text,
  p_notification_type text,
  p_dedup_key text,
  p_recipient text
)
RETURNS TABLE (
  claimed boolean,
  notification_id uuid,
  attempts integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_row public.booking_notifications;
BEGIN
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, attempts, lease_until
  )
  VALUES (
    p_store_id, p_booking_id, p_channel, p_notification_type, p_dedup_key, p_recipient,
    'pending', 1, now() + interval '2 minutes'
  )
  ON CONFLICT (booking_id, channel, notification_type, dedup_key) DO NOTHING
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  -- Try to re-claim an existing retryable failed row or expired lease (within 24h idempotency window)
  UPDATE public.booking_notifications
  SET status = 'pending',
      attempts = public.booking_notifications.attempts + 1,
      lease_until = now() + interval '2 minutes',
      updated_at = now()
  WHERE booking_id = p_booking_id
    AND channel = p_channel
    AND notification_type = p_notification_type
    AND dedup_key = p_dedup_key
    AND created_at > now() - interval '23 hours'
    AND (
      (status = 'failed' AND retryable = true AND public.booking_notifications.attempts < 5 AND (next_retry_at IS NULL OR next_retry_at <= now()))
      OR (status = 'pending' AND lease_until IS NOT NULL AND lease_until < now() AND public.booking_notifications.attempts < 5)
    )
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  SELECT * INTO v_row
  FROM public.booking_notifications
  WHERE booking_id = p_booking_id
    AND channel = p_channel
    AND notification_type = p_notification_type
    AND dedup_key = p_dedup_key;

  RETURN QUERY SELECT false, v_row.id, v_row.attempts;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_booking_notification(uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_booking_notification(uuid, uuid, text, text, text, text) TO service_role;

-- 8. anonymise_booking_client_atomic (UK GDPR scrub across all tables)
CREATE OR REPLACE FUNCTION public.anonymise_booking_client_atomic(
  p_store_id uuid,
  p_client_id uuid
)
RETURNS TABLE (
  mode text,
  scrubbed_bookings integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_has_paid boolean;
  v_booking_ids uuid[];
  v_scrubbed integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_clients
    WHERE store_id = p_store_id AND id = p_client_id
    FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'CLIENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]),
         COALESCE(bool_or(paid_amount_minor > 0), false)
  INTO v_booking_ids, v_has_paid
  FROM public.bookings
  WHERE store_id = p_store_id AND client_id = p_client_id;

  IF array_length(v_booking_ids, 1) IS NOT NULL THEN
    UPDATE public.bookings
    SET client_name_snapshot = 'Deleted client',
        client_email_snapshot = NULL,
        client_phone_snapshot = '',
        client_notes = '',
        private_notes = '',
        cancellation_reason = '',
        created_ip_hash = NULL,
        manage_token_hash = NULL,
        manage_token_version = manage_token_version + 1,
        manage_token_expires_at = now()
    WHERE id = ANY(v_booking_ids);

    GET DIAGNOSTICS v_scrubbed = ROW_COUNT;

    UPDATE public.booking_notifications
    SET recipient = '[redacted]', updated_at = now()
    WHERE booking_id = ANY(v_booking_ids);

    UPDATE public.booking_events
    SET metadata = '{"redacted": true}'::jsonb
    WHERE booking_id = ANY(v_booking_ids);
  END IF;

  IF v_has_paid THEN
    UPDATE public.booking_clients
    SET email = NULL,
        name = 'Deleted client',
        phone = '',
        private_notes = '',
        user_id = NULL,
        anonymised_at = now(),
        updated_at = now()
    WHERE store_id = p_store_id AND id = p_client_id;

    RETURN QUERY SELECT 'anonymised'::text, v_scrubbed;
  ELSE
    DELETE FROM public.booking_clients
    WHERE store_id = p_store_id AND id = p_client_id;

    RETURN QUERY SELECT 'deleted'::text, v_scrubbed;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.anonymise_booking_client_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymise_booking_client_atomic(uuid, uuid) TO service_role;
