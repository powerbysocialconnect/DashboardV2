-- PixeoCommerce Stalls — Batch 4a Follow-up: Report photo_urls array (up to 3 uploaded photos)
ALTER TABLE public.stall_reports
  ADD COLUMN IF NOT EXISTS photo_urls jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill existing single photo_url into photo_urls when empty
UPDATE public.stall_reports
SET photo_urls = jsonb_build_array(photo_url)
WHERE photo_url IS NOT NULL
  AND photo_url <> ''
  AND (photo_urls IS NULL OR jsonb_array_length(photo_urls) = 0);
