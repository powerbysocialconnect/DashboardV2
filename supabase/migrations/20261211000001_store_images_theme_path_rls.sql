-- Migration draft (NOT applied live without founder approval):
-- Allow store owners to access both legacy `<storeId>/...` and new `stores/<storeId>/...`
-- paths inside the `store-images` bucket via `store_image_path_owned_by_me`.

CREATE OR REPLACE FUNCTION public.store_image_path_owned_by_me(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.owner_id = auth.uid()
      AND (
        s.id::text = split_part(COALESCE(object_name, ''), '/', 1)
        OR (
          split_part(COALESCE(object_name, ''), '/', 1) = 'stores'
          AND s.id::text = split_part(COALESCE(object_name, ''), '/', 2)
        )
      )
  );
$$;
