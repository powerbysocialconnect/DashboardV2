-- Read-only checks for 20261222070000_stall_item_care_notes.sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'products'
  AND column_name = 'care_notes';
