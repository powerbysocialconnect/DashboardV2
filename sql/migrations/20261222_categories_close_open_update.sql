-- Migration: 20261222_categories_close_open_update.sql
-- Purpose: SECURITY. The policy categories_force_update lets ANY signed-in user change ANY
--          store's categories (FOR UPDATE ... USING (true) WITH CHECK (true)). Remove it.
--          Owners and platform admins keep full access through categories_owner_all_v2.
--          Not related to admin editing: it can run before or after 20261221.
--
-- The guard stops the migration, changing nothing, if the owner policy is missing,
-- so owners can never be locked out of their own categories.
--
-- Rollback (re-opens the hole, use only in an emergency):
--   CREATE POLICY categories_force_update ON public.categories
--     FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'categories'
      AND policyname = 'categories_owner_all_v2' AND cmd = 'ALL'
      AND qual LIKE '%owner_id = %uid()%' AND with_check LIKE '%owner_id = %uid()%'
  ) THEN
    RAISE EXCEPTION 'categories_owner_all_v2 is missing or different. Nothing was changed.';
  END IF;
END $$;

DROP POLICY IF EXISTS categories_force_update ON public.categories;

COMMIT;
