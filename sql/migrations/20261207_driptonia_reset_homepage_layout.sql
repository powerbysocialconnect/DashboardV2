-- One-off data fix for Driptonia (store_theme_configs.id = 856a2536-f3a1-4518-bb2d-f3738aad0232).
-- NOT APPLIED LIVE. Dry-run verified only; requires founder approval before applying.

begin;

update public.store_theme_configs
set
  homepage_layout = '[]'::jsonb,
  updated_at = now()
where id = '856a2536-f3a1-4518-bb2d-f3738aad0232'
  and store_id = '4bc18a65-32c9-4008-922a-9b0c9a390797';

commit;
