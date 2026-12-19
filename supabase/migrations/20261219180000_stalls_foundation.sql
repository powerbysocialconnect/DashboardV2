-- PixeoCommerce Stalls — Batch 1 Foundation Migration
-- Adds Stall lane metadata on stores, Stall item fields on products,
-- and admin-managed stall_social_networks table with the 18 starting networks.

-- 1. Stores: Stall lane, seller type (Private vs Trader), and stall settings
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS lane text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS seller_type text DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS business_contact jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS stall_open boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS stall_location text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS stall_bio text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS stall_social_config jsonb DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'stores_lane_check'
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_lane_check CHECK (lane IS NULL OR lane IN ('store', 'website', 'stall'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'stores_seller_type_check'
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_seller_type_check CHECK (seller_type IS NULL OR seller_type IN ('private', 'trader'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_stores_lane ON public.stores (lane) WHERE lane IS NOT NULL;

-- 2. Products: Stall-specific listing fields
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS item_type text NOT NULL DEFAULT 'physical',
  ADD COLUMN IF NOT EXISTS one_of_one boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS accept_offers boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS postage_price numeric(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS postage_service text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS size_label text DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_item_type_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_item_type_check CHECK (item_type IN ('physical', 'digital'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_postage_price_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_postage_price_check CHECK (postage_price >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_store_pinned ON public.products (store_id, pinned) WHERE pinned = true;

-- 3. Admin-managed Stall Social Networks table
CREATE TABLE IF NOT EXISTS public.stall_social_networks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  svg_markup text NOT NULL,
  url_pattern text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stall_social_networks ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'stall_social_networks'
      AND policyname = 'stall_social_networks_public_read'
  ) THEN
    CREATE POLICY stall_social_networks_public_read
      ON public.stall_social_networks
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'stall_social_networks'
      AND policyname = 'stall_social_networks_admin_write'
  ) THEN
    CREATE POLICY stall_social_networks_admin_write
      ON public.stall_social_networks
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid() AND profiles.is_admin = true
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid() AND profiles.is_admin = true
        )
      );
  END IF;
END $$;

-- Seed the 18 starting social networks (idempotent on slug)
INSERT INTO public.stall_social_networks (slug, name, svg_markup, url_pattern, enabled, sort_order)
VALUES
  (
    'instagram',
    'Instagram',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".7" fill="currentColor"/></svg>',
    'https://www.instagram.com/{handle}',
    true,
    1
  ),
  (
    'tiktok',
    'TikTok',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 2c.3 2.8 1.8 4.4 4.4 4.6v3.2a9 9 0 0 1-4.4-1.4v6.2A6.3 6.3 0 1 1 10.3 8v3.3a3 3 0 1 0 3 3V2z"/></svg>',
    'https://www.tiktok.com/@{handle}',
    true,
    2
  ),
  (
    'x',
    'X',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    'https://x.com/{handle}',
    true,
    3
  ),
  (
    'youtube',
    'YouTube',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3Z" fill="currentColor"/></svg>',
    'https://www.youtube.com/@{handle}',
    true,
    4
  ),
  (
    'snapchat',
    'Snapchat',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-3.2 0-5.2 2.2-5.2 5.4v1.8c-.7.2-1.6.1-2 .6-.3.4.1 1.1 1.2 1.4.4.1.6.4.4.8-.6 1.5-2.1 2.7-3.4 3.2.4.7 1.6 1 2.7 1.2.4.1.5.5.7 1 .8-.1 1.9-.3 2.9.2 1 .5 1.8.9 2.7.9s1.7-.4 2.7-.9c1-.5 2.1-.3 2.9-.2.2-.5.3-.9.7-1 1.1-.2 2.3-.5 2.7-1.2-1.3-.5-2.8-1.7-3.4-3.2-.2-.4 0-.7.4-.8 1.1-.3 1.5-1 1.2-1.4-.4-.5-1.3-.4-2-.6V8.4C17.2 5.2 15.2 3 12 3Z"/></svg>',
    'https://www.snapchat.com/add/{handle}',
    true,
    5
  ),
  (
    'facebook',
    'Facebook',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4z"/></svg>',
    'https://www.facebook.com/{handle}',
    true,
    6
  ),
  (
    'threads',
    'Threads',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12a7 7 0 1 1-3.2-5.9M15 9.5a3 3 0 1 0 0 5c1.8 0 3.5-1.2 3.5-3.5 0-4.2-3-7-6.5-7-4.5 0-8 3.5-8 8s3.5 8 8 8c2.6 0 4.8-1 6.2-2.6"/></svg>',
    'https://www.threads.net/@{handle}',
    true,
    7
  ),
  (
    'pinterest',
    'Pinterest',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10.5 16.5 12 10m-1.5 4.2c.6.6 1.5.8 2.4.5 1.8-.6 2.8-2.4 2.5-4.4-.3-2-2-3.3-4-3.3-2.3 0-4 1.6-4 3.8 0 1 .4 1.8 1 2.2"/></svg>',
    'https://www.pinterest.com/{handle}',
    true,
    8
  ),
  (
    'twitch',
    'Twitch',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h16v11l-4 4h-4l-3 3v-3H4zM10 8v4m5-4v4"/></svg>',
    'https://www.twitch.tv/{handle}',
    true,
    9
  ),
  (
    'discord',
    'Discord',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 7.5c2.2-.7 4.8-.7 7 0l1.5-1.5c1.8 1 3 3.5 3.5 7.5-1.3 1.8-3 2.8-5 3.2l-.9-1.5c-1.7.4-3.5.4-5.2 0l-.9 1.5c-2-.4-3.7-1.4-5-3.2.5-4 1.7-6.5 3.5-7.5z"/><circle cx="9.5" cy="12" r="1" fill="currentColor"/><circle cx="14.5" cy="12" r="1" fill="currentColor"/></svg>',
    'https://discord.gg/{handle}',
    true,
    10
  ),
  (
    'whatsapp',
    'WhatsApp',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20l1.4-4.2A8 8 0 1 1 8.2 19.6z"/><path d="M9.5 9.5c.3 1.8 2.2 3.7 4 4l1.2-1 1.8.8-.6 1.7c-2.6.5-6.6-3.5-6.1-6.1l1.7-.6.8 1.8z"/></svg>',
    'https://wa.me/{handle}',
    true,
    11
  ),
  (
    'spotify',
    'Spotify',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm4.8 16.1a.8.8 0 0 1-1.1.3c-2.8-1.7-6.2-2.1-10.2-1.2a.8.8 0 1 1-.4-1.6c4.4-1 8.2-.5 11.4 1.4.4.2.5.7.3 1.1Zm1.5-3.3a1 1 0 0 1-1.4.3c-3.2-2-8-2.5-11.7-1.4a1 1 0 0 1-.6-1.9c4.3-1.3 9.7-.6 13.4 1.6.5.3.6.9.3 1.4Zm.1-3.5C14.7 8 8.5 7.8 5 8.9a1.2 1.2 0 0 1-.7-2.3c4.1-1.2 10.9-1 15.4 1.6a1.2 1.2 0 0 1-1.3 2.1Z"/></svg>',
    'https://open.spotify.com/artist/{handle}',
    true,
    12
  ),
  (
    'soundcloud',
    'SoundCloud',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14v3m3-5v5m3-7v7m3-8a4.5 4.5 0 0 1 8.4 2.2A3 3 0 0 1 19.5 17H12z"/></svg>',
    'https://soundcloud.com/{handle}',
    true,
    13
  ),
  (
    'apple-music',
    'Apple Music',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10-2a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM9 17.5V7l10-2v10.5"/></svg>',
    'https://music.apple.com/artist/{handle}',
    true,
    14
  ),
  (
    'depop',
    'Depop',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M13.5 7.5v9M13.5 12a3 3 0 1 0 0 4.5"/></svg>',
    'https://www.depop.com/{handle}',
    true,
    15
  ),
  (
    'vinted',
    'Vinted',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l6 14 8-14"/></svg>',
    'https://www.vinted.co.uk/member/{handle}',
    true,
    16
  ),
  (
    'ebay',
    'eBay',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h6a3 3 0 1 0-1 2.2M13 8v8m0-3a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0"/></svg>',
    'https://www.ebay.co.uk/usr/{handle}',
    true,
    17
  ),
  (
    'website',
    'Website',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    '{handle}',
    true,
    18
  )
ON CONFLICT (slug) DO NOTHING;
