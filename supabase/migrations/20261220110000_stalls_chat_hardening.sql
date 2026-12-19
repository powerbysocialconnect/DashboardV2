-- PixeoCommerce Stalls, Batch 3 hardening (Sage review): revocable chat links, a database-backed rate limit,
-- a thread per first message (never attach to a thread by email alone), and a guard on stall chat notes.

-- 1. Chat links can be revoked or rotated: bump token_version and every link already sent stops working.
ALTER TABLE public.stall_threads ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;

-- 2. A first message always makes its own thread, so the same email can have several. The old unique
--    indexes would have let a post by email alone reopen someone else's chat.
DROP INDEX IF EXISTS public.stall_threads_buyer_item;
DROP INDEX IF EXISTS public.stall_threads_buyer_general;
CREATE INDEX IF NOT EXISTS stall_threads_buyer_lookup ON public.stall_threads (store_id, buyer_email, created_at DESC);

-- 3. Rate limit counted in the database, so it holds across servers and restarts. One row per key and window.
CREATE TABLE IF NOT EXISTS public.stall_rate_hits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);
ALTER TABLE public.stall_rate_hits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stall_rate_hits FROM anon, authenticated;
GRANT ALL ON public.stall_rate_hits TO service_role;

-- Counts one hit and answers true when the key is now over its limit for this window.
CREATE OR REPLACE FUNCTION public.stall_rate_hit(p_key text, p_window_seconds integer, p_max integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  w timestamptz;
  n integer;
BEGIN
  IF p_window_seconds < 1 THEN p_window_seconds := 60; END IF;
  w := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
  INSERT INTO public.stall_rate_hits (key, window_start, hits) VALUES (left(p_key, 200), w, 1)
  ON CONFLICT (key, window_start) DO UPDATE SET hits = public.stall_rate_hits.hits + 1
  RETURNING hits INTO n;
  IF random() < 0.02 THEN
    DELETE FROM public.stall_rate_hits WHERE window_start < now() - interval '1 day';
  END IF;
  RETURN n > p_max;
END;
$$;
REVOKE ALL ON FUNCTION public.stall_rate_hit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stall_rate_hit(text, integer, integer) TO service_role;

-- 4. Stall chat notes belong to the stall's own thread, and only the server (service role) may write them:
--    an owner on the normal client cannot attach notes to another store's thread, or edit what a buyer wrote.
CREATE OR REPLACE FUNCTION public.project_notes_stall_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  thread_store uuid;
  caller text := coalesce(auth.role(), current_user);
BEGIN
  IF NEW.stall_thread_id IS NOT NULL THEN
    SELECT store_id INTO thread_store FROM public.stall_threads WHERE id = NEW.stall_thread_id;
    IF thread_store IS NULL OR thread_store IS DISTINCT FROM NEW.store_id THEN
      RAISE EXCEPTION 'stall chat note must belong to a thread of the same store';
    END IF;
  END IF;
  IF caller IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' AND NEW.stall_thread_id IS NOT NULL THEN
      RAISE EXCEPTION 'stall chat notes are written by the server only';
    END IF;
    IF TG_OP = 'UPDATE' AND (OLD.stall_thread_id IS NOT NULL OR NEW.stall_thread_id IS NOT NULL) THEN
      IF NEW.stall_thread_id IS DISTINCT FROM OLD.stall_thread_id
         OR NEW.store_id IS DISTINCT FROM OLD.store_id
         OR NEW.sender_role IS DISTINCT FROM OLD.sender_role
         OR NEW.message IS DISTINCT FROM OLD.message THEN
        RAISE EXCEPTION 'stall chat notes cannot be edited';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS project_notes_stall_guard ON public.project_notes;
CREATE TRIGGER project_notes_stall_guard
  BEFORE INSERT OR UPDATE ON public.project_notes
  FOR EACH ROW EXECUTE FUNCTION public.project_notes_stall_guard();
