-- Editor Core Systems: Store Menus + Atomic Menu Replace RPC + Theme Draft/Publish Columns.
-- Additive migration; zero impact on live storefront reads.
-- TEST DB first; live apply requires explicit founder approval.

BEGIN;

-- 0. Ensure owns_store() helper exists (matches 20261209_variants_v2.sql so migration stands alone)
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

-- 1. Navigation menus ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  handle text NOT NULL CHECK (handle ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' AND length(handle) <= 60),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
  location text NOT NULL DEFAULT 'custom' CHECK (location IN ('header', 'footer', 'custom')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, handle)
);

CREATE INDEX IF NOT EXISTS idx_store_menus_store_location
  ON public.store_menus (store_id, location);

CREATE TABLE IF NOT EXISTS public.store_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.store_menus(id) ON DELETE CASCADE,
  parent_id uuid NULL REFERENCES public.store_menu_items(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
  link_type text NOT NULL CHECK (link_type IN ('page', 'category', 'product', 'custom')),
  target_id uuid NULL,
  target_url text NULL,
  open_in_new_tab boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_menu_items_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_store_menu_items_menu_pos
  ON public.store_menu_items (menu_id, position);
CREATE INDEX IF NOT EXISTS idx_store_menu_items_target
  ON public.store_menu_items (link_type, target_id) WHERE target_id IS NOT NULL;

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.touch_store_menus_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_menus_updated_at ON public.store_menus;
CREATE TRIGGER trg_store_menus_updated_at
  BEFORE UPDATE ON public.store_menus
  FOR EACH ROW EXECUTE FUNCTION public.touch_store_menus_updated_at();

DROP TRIGGER IF EXISTS trg_store_menu_items_updated_at ON public.store_menu_items;
CREATE TRIGGER trg_store_menu_items_updated_at
  BEFORE UPDATE ON public.store_menu_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_store_menus_updated_at();

-- RLS & Grants
ALTER TABLE public.store_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_menu_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_menus_owner_all ON public.store_menus;
CREATE POLICY store_menus_owner_all ON public.store_menus
  FOR ALL TO authenticated
  USING (public.owns_store(store_id))
  WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS store_menus_public_read ON public.store_menus;
CREATE POLICY store_menus_public_read ON public.store_menus
  FOR SELECT
  USING (public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS store_menu_items_owner_all ON public.store_menu_items;
CREATE POLICY store_menu_items_owner_all ON public.store_menu_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.store_menus m
      WHERE m.id = menu_id AND public.owns_store(m.store_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.store_menus m
      WHERE m.id = menu_id AND public.owns_store(m.store_id)
    )
  );

DROP POLICY IF EXISTS store_menu_items_public_read ON public.store_menu_items;
CREATE POLICY store_menu_items_public_read ON public.store_menu_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.store_menus m
      WHERE m.id = menu_id AND public.is_store_publicly_accessible(m.store_id)
    )
  );

REVOKE ALL ON public.store_menus, public.store_menu_items FROM anon;
GRANT SELECT ON public.store_menus, public.store_menu_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_menus, public.store_menu_items TO authenticated;
GRANT ALL ON public.store_menus, public.store_menu_items TO service_role;

-- 2. Atomic menu + 2-level items replacement RPC ---------------------------------------------
-- p_items: [{ "label", "link_type", "target_id", "target_url", "open_in_new_tab",
--             "children": [{ "label", "link_type", "target_id", "target_url", "open_in_new_tab" }] }]
-- Runs as SECURITY INVOKER so RLS (or service_role) applies.
CREATE OR REPLACE FUNCTION public.replace_store_menu_items(
  p_menu_id uuid,
  p_title text,
  p_location text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  v_item jsonb;
  v_child jsonb;
  v_parent_id uuid;
  v_pos integer := 0;
  v_child_pos integer;
  v_inserted integer := 0;
BEGIN
  IF jsonb_typeof(COALESCE(p_items, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'items must be an array' USING ERRCODE = '22023';
  END IF;

  UPDATE public.store_menus
     SET title = COALESCE(NULLIF(trim(p_title), ''), title),
         location = COALESCE(NULLIF(trim(p_location), ''), location),
         updated_at = now()
   WHERE id = p_menu_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'menu not found' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.store_menu_items WHERE menu_id = p_menu_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) LOOP
    INSERT INTO public.store_menu_items (
      menu_id, parent_id, label, link_type, target_id, target_url, open_in_new_tab, position
    ) VALUES (
      p_menu_id,
      NULL,
      trim(COALESCE(v_item->>'label', '')),
      COALESCE(v_item->>'link_type', 'custom'),
      NULLIF(v_item->>'target_id', '')::uuid,
      NULLIF(trim(COALESCE(v_item->>'target_url', '')), ''),
      COALESCE((v_item->>'open_in_new_tab')::boolean, false),
      v_pos
    )
    RETURNING id INTO v_parent_id;

    v_pos := v_pos + 1;
    v_inserted := v_inserted + 1;

    IF jsonb_typeof(v_item->'children') = 'array' THEN
      v_child_pos := 0;
      FOR v_child IN SELECT value FROM jsonb_array_elements(v_item->'children') LOOP
        IF jsonb_typeof(v_child->'children') = 'array' AND jsonb_array_length(v_child->'children') > 0 THEN
          RAISE EXCEPTION 'MENU_MAX_DEPTH: menu items support at most 2 levels' USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.store_menu_items (
          menu_id, parent_id, label, link_type, target_id, target_url, open_in_new_tab, position
        ) VALUES (
          p_menu_id,
          v_parent_id,
          trim(COALESCE(v_child->>'label', '')),
          COALESCE(v_child->>'link_type', 'custom'),
          NULLIF(v_child->>'target_id', '')::uuid,
          NULLIF(trim(COALESCE(v_child->>'target_url', '')), ''),
          COALESCE((v_child->>'open_in_new_tab')::boolean, false),
          v_child_pos
        );
        v_child_pos := v_child_pos + 1;
        v_inserted := v_inserted + 1;
      END LOOP;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('menu_id', p_menu_id, 'item_count', v_inserted);
END;
$$;

REVOKE ALL ON FUNCTION public.replace_store_menu_items(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_store_menu_items(uuid, text, text, jsonb) TO authenticated, service_role;

-- 3. Theme Draft / Publish columns on store_theme_configs ------------------------------------
ALTER TABLE public.store_theme_configs
  ADD COLUMN IF NOT EXISTS draft_theme_code text NULL,
  ADD COLUMN IF NOT EXISTS draft_theme_settings jsonb NULL,
  ADD COLUMN IF NOT EXISTS draft_homepage_layout jsonb NULL,
  ADD COLUMN IF NOT EXISTS draft_updated_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS published_at timestamptz NULL;

COMMIT;
