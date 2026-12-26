-- ============================================================================
-- PixeoCommerce Local Test Environment — Deterministic Seed Data
-- Matches C:\Users\mulag\OpenBot\Shared\PixeoCommerce_Local_Test\SEED_CONTRACT.md
-- ============================================================================

-- 1. Platform Plans (copied from live reference table)
INSERT INTO public.plans (
  slug, track, display_name,
  stripe_price_id_monthly, stripe_price_id_yearly, stripe_price_id_onetime,
  max_products, max_pages, max_storage_mb,
  allowed_template_tiers, custom_domain_allowed, stripe_connect_allowed, grace_period_days
) VALUES
  ('maintain-store', 'store', 'Maintenance Store', NULL, NULL, NULL, NULL, NULL, NULL, ARRAY['starter'], true, true, 90),
  ('maintain-site', 'site', 'Maintenance Site', NULL, NULL, NULL, 0, NULL, NULL, ARRAY['starter'], true, false, 90),
  ('pro-site', 'site', 'Pro Site', NULL, NULL, NULL, 0, NULL, NULL, ARRAY['starter'], true, false, 90),
  ('starter-complete', 'bundle', 'Starter Complete', 'price_1RlqeIKHnHOLYEjJmS0xjwOs', NULL, NULL, NULL, NULL, NULL, ARRAY['starter'], true, true, 90),
  ('pro-complete', 'bundle', 'Pro Complete', 'price_1RlqZaKHnHOLYEjJKSsnBsI6', NULL, NULL, NULL, NULL, NULL, ARRAY['starter'], true, true, 90),
  ('elite-complete', 'bundle', 'Elite Complete', 'price_1Rlqc2KHnHOLYEjJoxfGUogJ', NULL, NULL, NULL, NULL, NULL, ARRAY['starter'], true, true, 90),
  ('launch-store', 'store', 'Launch Store', NULL, NULL, NULL, NULL, 5, 1024, ARRAY['starter'], false, true, 90),
  ('starter-store', 'store', 'Entry Online Store', NULL, NULL, NULL, 50, 5, 1024, ARRAY['starter'], true, true, 90),
  ('growth-store', 'store', 'Growth Store', NULL, NULL, NULL, NULL, NULL, 2048, ARRAY['starter'], true, true, 90),
  ('premium-store', 'store', 'Premium Store', NULL, NULL, NULL, NULL, NULL, 10240, ARRAY['starter'], true, true, 90),
  ('pro-store', 'store', 'Pro Store', NULL, NULL, NULL, NULL, NULL, 51200, ARRAY['starter'], true, true, 90),
  ('custom-store', 'store', 'Custom Store', NULL, NULL, NULL, NULL, NULL, 102400, ARRAY['starter'], true, true, 90),
  ('basic-site', 'site', 'Entry Website', 'price_1RlqQEKHnHOLYEjJdq8ylQMM', 'price_1RlqQWKHnHOLYEjJ6vCPAfKE', NULL, 0, 3, 1024, ARRAY['starter'], true, false, 90),
  ('growth-site', 'site', 'Growth Website', NULL, NULL, NULL, 0, NULL, 2048, ARRAY['starter'], true, false, 90),
  ('custom-site', 'site', 'Custom Site', NULL, NULL, NULL, 0, NULL, 102400, ARRAY['starter'], true, false, 90),
  ('website-bookings-blog', 'site', 'Website + Bookings + Blog', NULL, NULL, NULL, 0, NULL, 51200, ARRAY['starter'], true, false, 90),
  ('starter-site', 'store', 'Starter Site', NULL, NULL, NULL, NULL, 5, 1024, ARRAY['starter'], false, true, 90),
  ('stall-basic', 'store', 'Stall Basic', NULL, NULL, NULL, 10, NULL, NULL, ARRAY['starter'], false, true, 90),
  ('stall-plus', 'store', 'Stall Plus', NULL, NULL, NULL, 40, NULL, NULL, ARRAY['starter'], true, true, 90),
  ('stall-pro', 'store', 'Stall Pro', NULL, NULL, NULL, 75, NULL, NULL, ARRAY['starter'], true, true, 90)
ON CONFLICT (slug) DO NOTHING;

-- 2. Legacy Plan Limits (copied from live reference table)
INSERT INTO public.plan_limits (id, plan_name, max_products) VALUES
  ('bf679f03-75b5-41d5-a77f-5f4e8a85ff65', 'Starter Store', 100),
  ('c529f675-af94-4744-91ac-31df027eddfd', 'Premium Store', 250),
  ('856e4ff9-1543-4b56-ac57-8ee8a5e09101', 'Store Maintenance', 500),
  ('23223027-e647-4e0d-a98c-14e3568019ea', '🌱 Starter Store', 100),
  ('ebf8f1eb-18d1-4b99-aed1-2e5d2dd9308f', '🛒 Premium Store', 250),
  ('86c73a5a-a44c-43a9-b22c-fda4496aca15', '🔧 Store Maintenance', 500)
ON CONFLICT (id) DO NOTHING;

-- 3. Auth Users & Profiles (Admin + Store Owner)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change_token_new, email_change
) VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111101',
    'authenticated', 'authenticated',
    'admin@pixeocommerce.local',
    extensions.crypt('PixeoLocalTest!2026', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Pixeo Local Admin"}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111102',
    'authenticated', 'authenticated',
    'owner@pixeocommerce.local',
    extensions.crypt('PixeoLocalTest!2026', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Pixeo Local Owner"}'::jsonb,
    now(), now(), '', '', '', ''
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
) VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    '11111111-1111-4111-8111-111111111101',
    '{"sub":"11111111-1111-4111-8111-111111111101","email":"admin@pixeocommerce.local"}'::jsonb,
    'email',
    '11111111-1111-4111-8111-111111111101',
    now(), now(), now()
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    '11111111-1111-4111-8111-111111111102',
    '{"sub":"11111111-1111-4111-8111-111111111102","email":"owner@pixeocommerce.local"}'::jsonb,
    'email',
    '11111111-1111-4111-8111-111111111102',
    now(), now(), now()
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (
  id, email, full_name, email_verified, is_admin, subscription_status, subscription_plan
) VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'admin@pixeocommerce.local',
    'Pixeo Local Admin',
    true, true, 'active', 'custom-store'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'owner@pixeocommerce.local',
    'Pixeo Local Owner',
    true, false, 'active', 'custom-store'
  )
ON CONFLICT (id) DO UPDATE SET
  is_admin = EXCLUDED.is_admin,
  email_verified = EXCLUDED.email_verified,
  subscription_status = EXCLUDED.subscription_status,
  subscription_plan = EXCLUDED.subscription_plan;

-- 4. Stores (driptonia-test custom store + north-test standard store)
INSERT INTO public.stores (
  id, owner_id, name, subdomain, description, contact_email,
  currency, timezone, language, current_plan_name,
  status, public_status, billing_status, access_mode,
  onboarding_completed, custom_storefront_url, launched_at, published_at
) VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111102',
    'Driptonia Test',
    'driptonia-test',
    'Local test custom storefront for Driptonia',
    'owner@pixeocommerce.local',
    'GBP', 'gmt', 'en', 'custom-store',
    'active', 'active', 'active', 'public',
    true, 'http://localhost:3001', now(), now()
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111102',
    'North Test Store',
    'north-test',
    'Local test standard store using core theme',
    'owner@pixeocommerce.local',
    'GBP', 'gmt', 'en', 'starter-store',
    'active', 'active', 'active', 'public',
    true, NULL, now(), now()
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.store_theme_configs (
  id, store_id, theme_code, theme_settings, homepage_layout
) VALUES (
  '22222222-2222-4222-8222-222222222299',
  '22222222-2222-4222-8222-222222222202',
  'core',
  '{}'::jsonb,
  '{}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 5. Categories (driptonia-test)
INSERT INTO public.categories (id, store_id, name, slug, sort_order, active) VALUES
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'Hoodies & Sweats', 'hoodies-sweats', 1, true),
  ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222201', 'Tees', 'tees', 2, true),
  ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222201', 'Outerwear', 'outerwear', 3, true),
  ('33333333-3333-4333-8333-333333333304', '22222222-2222-4222-8222-222222222201', 'Accessories', 'accessories', 4, true)
ON CONFLICT (id) DO NOTHING;

-- 6. Products (8 on driptonia-test, 2 on north-test)
INSERT INTO public.products (
  id, store_id, name, description, price, compare_at_price, stock,
  category_id, category, colors, sizes, active, status, visibility, featured, best_seller, new_arrival
) VALUES
  ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222201', 'Core Heavyweight Hoodie', '480gsm brushed cotton fleece hoodie with dropped shoulders.', 68.00, NULL, 29, '33333333-3333-4333-8333-333333333301', 'Hoodies & Sweats', ARRAY['Black','Stone'], ARRAY['S','M','L'], true, 'active', 'public', true, true, false),
  ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222201', 'Drop-Shoulder Graphic Tee', '260gsm combed cotton boxy tee (on sale).', 32.00, 40.00, 43, '33333333-3333-4333-8333-333333333302', 'Tees', ARRAY['Washed Black','Chalk'], ARRAY['S','M','L'], true, 'active', 'public', true, false, true),
  ('44444444-4444-4444-8444-444444444403', '22222222-2222-4222-8222-222222222201', 'Core Track Jacket', 'Structured nylon shell track jacket with tonal piping.', 95.00, NULL, 15, '33333333-3333-4333-8333-333333333303', 'Outerwear', ARRAY['Obsidian','Slate'], ARRAY['M','L'], true, 'active', 'public', true, false, false),
  ('44444444-4444-4444-8444-444444444404', '22222222-2222-4222-8222-222222222201', 'Boxy Logo Crewneck', '420gsm loopback cotton crewneck sweatshirt.', 58.00, NULL, 24, '33333333-3333-4333-8333-333333333301', 'Hoodies & Sweats', ARRAY['Charcoal','Heather Grey'], ARRAY['S','M','L'], true, 'active', 'public', false, true, false),
  ('44444444-4444-4444-8444-444444444405', '22222222-2222-4222-8222-222222222201', 'Ripstop Cargo Pant', 'Relaxed utility cargo trouser with articulated knees.', 84.00, NULL, 21, '33333333-3333-4333-8333-333333333303', 'Outerwear', ARRAY['Olive','Black'], ARRAY['M','L'], true, 'active', 'public', false, false, true),
  ('44444444-4444-4444-8444-444444444406', '22222222-2222-4222-8222-222222222201', 'Ribbed Knit Beanie', 'Midweight fisherman rib knit beanie.', 24.00, NULL, 34, '33333333-3333-4333-8333-333333333304', 'Accessories', ARRAY['Black','Cream'], ARRAY['One Size'], true, 'active', 'public', false, false, false),
  ('44444444-4444-4444-8444-444444444407', '22222222-2222-4222-8222-222222222201', 'Heavyweight Long Sleeve Tee', '280gsm long sleeve jersey tee with ribbed cuffs.', 38.00, NULL, 28, '33333333-3333-4333-8333-333333333302', 'Tees', ARRAY['White','Forest'], ARRAY['S','M','L'], true, 'active', 'public', false, false, false),
  ('44444444-4444-4444-8444-444444444408', '22222222-2222-4222-8222-222222222201', 'Canvas Crossbody Bag', '14oz waxed cotton canvas everyday crossbody bag.', 45.00, NULL, 12, '33333333-3333-4333-8333-333333333304', 'Accessories', ARRAY['Black'], ARRAY['One Size'], true, 'active', 'public', false, false, false),
  ('44444444-4444-4444-8444-444444444409', '22222222-2222-4222-8222-222222222202', 'North Essential Tee', 'Everyday organic cotton tee.', 28.00, NULL, 20, NULL, NULL, ARRAY['Navy','White'], ARRAY['M','L'], true, 'active', 'public', true, false, false),
  ('44444444-4444-4444-8444-444444444410', '22222222-2222-4222-8222-222222222202', 'North Everyday Cap', 'Six-panel brushed twill cap.', 22.00, NULL, 15, NULL, NULL, ARRAY['Sand'], ARRAY['One Size'], true, 'active', 'public', false, false, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_categories (id, product_id, category_id) VALUES
  ('55555555-5555-4555-8555-555555555501', '44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333301'),
  ('55555555-5555-4555-8555-555555555502', '44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333302'),
  ('55555555-5555-4555-8555-555555555503', '44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333303'),
  ('55555555-5555-4555-8555-555555555504', '44444444-4444-4444-8444-444444444404', '33333333-3333-4333-8333-333333333301'),
  ('55555555-5555-4555-8555-555555555505', '44444444-4444-4444-8444-444444444405', '33333333-3333-4333-8333-333333333303'),
  ('55555555-5555-4555-8555-555555555506', '44444444-4444-4444-8444-444444444406', '33333333-3333-4333-8333-333333333304'),
  ('55555555-5555-4555-8555-555555555507', '44444444-4444-4444-8444-444444444407', '33333333-3333-4333-8333-333333333302'),
  ('55555555-5555-4555-8555-555555555508', '44444444-4444-4444-8444-444444444408', '33333333-3333-4333-8333-333333333304')
ON CONFLICT (id) DO NOTHING;

-- 7. Product Option Groups, Values & Variants (including sold-out Black / L on Core Heavyweight Hoodie)
INSERT INTO public.product_option_groups (id, product_id, name, position) VALUES
  ('66666666-6666-4666-8666-666666660101', '44444444-4444-4444-8444-444444444401', 'Colour', 0),
  ('66666666-6666-4666-8666-666666660102', '44444444-4444-4444-8444-444444444401', 'Size', 1),
  ('66666666-6666-4666-8666-666666660201', '44444444-4444-4444-8444-444444444402', 'Colour', 0),
  ('66666666-6666-4666-8666-666666660202', '44444444-4444-4444-8444-444444444402', 'Size', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_option_values (id, option_group_id, value) VALUES
  ('77777777-7777-4777-8777-777777770101', '66666666-6666-4666-8666-666666660101', 'Black'),
  ('77777777-7777-4777-8777-777777770102', '66666666-6666-4666-8666-666666660101', 'Stone'),
  ('77777777-7777-4777-8777-777777770103', '66666666-6666-4666-8666-666666660102', 'S'),
  ('77777777-7777-4777-8777-777777770104', '66666666-6666-4666-8666-666666660102', 'M'),
  ('77777777-7777-4777-8777-777777770105', '66666666-6666-4666-8666-666666660102', 'L'),
  ('77777777-7777-4777-8777-777777770201', '66666666-6666-4666-8666-666666660201', 'Washed Black'),
  ('77777777-7777-4777-8777-777777770202', '66666666-6666-4666-8666-666666660201', 'Chalk'),
  ('77777777-7777-4777-8777-777777770203', '66666666-6666-4666-8666-666666660202', 'S'),
  ('77777777-7777-4777-8777-777777770204', '66666666-6666-4666-8666-666666660202', 'M'),
  ('77777777-7777-4777-8777-777777770205', '66666666-6666-4666-8666-666666660202', 'L')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_variants (id, product_id, sku, price, compare_at_price, stock, active, is_default) VALUES
  -- Core Heavyweight Hoodie (Black / L is sold out: stock = 0)
  ('88888888-8888-4888-8888-888888880101', '44444444-4444-4444-8444-444444444401', 'DRP-HD-BLK-S', 68.00, NULL, 10, true, true),
  ('88888888-8888-4888-8888-888888880102', '44444444-4444-4444-8444-444444444401', 'DRP-HD-BLK-M', 68.00, NULL, 8, true, false),
  ('88888888-8888-4888-8888-888888880103', '44444444-4444-4444-8444-444444444401', 'DRP-HD-BLK-L', 68.00, NULL, 0, true, false),
  ('88888888-8888-4888-8888-888888880104', '44444444-4444-4444-8444-444444444401', 'DRP-HD-STN-M', 68.00, NULL, 6, true, false),
  ('88888888-8888-4888-8888-888888880105', '44444444-4444-4444-8444-444444444401', 'DRP-HD-STN-L', 68.00, NULL, 5, true, false),
  -- Drop-Shoulder Graphic Tee (Sale: £32.00 vs £40.00)
  ('88888888-8888-4888-8888-888888880201', '44444444-4444-4444-8444-444444444402', 'DRP-GT-WBK-S', 32.00, 40.00, 12, true, true),
  ('88888888-8888-4888-8888-888888880202', '44444444-4444-4444-8444-444444444402', 'DRP-GT-WBK-M', 32.00, 40.00, 15, true, false),
  ('88888888-8888-4888-8888-888888880203', '44444444-4444-4444-8444-444444444402', 'DRP-GT-CHK-M', 32.00, 40.00, 9, true, false),
  ('88888888-8888-4888-8888-888888880204', '44444444-4444-4444-8444-444444444402', 'DRP-GT-CHK-L', 32.00, 40.00, 7, true, false),
  -- Remaining products (default variants)
  ('88888888-8888-4888-8888-888888880301', '44444444-4444-4444-8444-444444444403', 'DRP-TJ-OBS-M', 95.00, NULL, 6, true, true),
  ('88888888-8888-4888-8888-888888880302', '44444444-4444-4444-8444-444444444403', 'DRP-TJ-OBS-L', 95.00, NULL, 4, true, false),
  ('88888888-8888-4888-8888-888888880303', '44444444-4444-4444-8444-444444444403', 'DRP-TJ-SLT-M', 95.00, NULL, 5, true, false),
  ('88888888-8888-4888-8888-888888880401', '44444444-4444-4444-8444-444444444404', 'DRP-CR-CHR-S', 58.00, NULL, 8, true, true),
  ('88888888-8888-4888-8888-888888880402', '44444444-4444-4444-8444-444444444404', 'DRP-CR-CHR-M', 58.00, NULL, 10, true, false),
  ('88888888-8888-4888-8888-888888880403', '44444444-4444-4444-8444-444444444404', 'DRP-CR-HGR-L', 58.00, NULL, 6, true, false),
  ('88888888-8888-4888-8888-888888880501', '44444444-4444-4444-8444-444444444405', 'DRP-CP-OLV-M', 84.00, NULL, 7, true, true),
  ('88888888-8888-4888-8888-888888880502', '44444444-4444-4444-8444-444444444405', 'DRP-CP-OLV-L', 84.00, NULL, 5, true, false),
  ('88888888-8888-4888-8888-888888880503', '44444444-4444-4444-8444-444444444405', 'DRP-CP-BLK-M', 84.00, NULL, 9, true, false),
  ('88888888-8888-4888-8888-888888880601', '44444444-4444-4444-8444-444444444406', 'DRP-BN-BLK-OS', 24.00, NULL, 20, true, true),
  ('88888888-8888-4888-8888-888888880602', '44444444-4444-4444-8444-444444444406', 'DRP-BN-CRM-OS', 24.00, NULL, 14, true, false),
  ('88888888-8888-4888-8888-888888880701', '44444444-4444-4444-8444-444444444407', 'DRP-LS-WHT-S', 38.00, NULL, 10, true, true),
  ('88888888-8888-4888-8888-888888880702', '44444444-4444-4444-8444-444444444407', 'DRP-LS-WHT-M', 38.00, NULL, 10, true, false),
  ('88888888-8888-4888-8888-888888880703', '44444444-4444-4444-8444-444444444407', 'DRP-LS-FOR-L', 38.00, NULL, 8, true, false),
  ('88888888-8888-4888-8888-888888880801', '44444444-4444-4444-8444-444444444408', 'DRP-BG-BLK-OS', 45.00, NULL, 12, true, true),
  ('88888888-8888-4888-8888-888888880901', '44444444-4444-4444-8444-444444444409', 'NTH-ET-NVY-M', 28.00, NULL, 10, true, true),
  ('88888888-8888-4888-8888-888888880902', '44444444-4444-4444-8444-444444444409', 'NTH-ET-WHT-L', 28.00, NULL, 10, true, false),
  ('88888888-8888-4888-8888-888888881001', '44444444-4444-4444-8444-444444444410', 'NTH-EC-SND-OS', 22.00, NULL, 15, true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_variant_options (variant_id, option_value_id) VALUES
  -- Core Heavyweight Hoodie
  ('88888888-8888-4888-8888-888888880101', '77777777-7777-4777-8777-777777770101'),
  ('88888888-8888-4888-8888-888888880101', '77777777-7777-4777-8777-777777770103'),
  ('88888888-8888-4888-8888-888888880102', '77777777-7777-4777-8777-777777770101'),
  ('88888888-8888-4888-8888-888888880102', '77777777-7777-4777-8777-777777770104'),
  ('88888888-8888-4888-8888-888888880103', '77777777-7777-4777-8777-777777770101'),
  ('88888888-8888-4888-8888-888888880103', '77777777-7777-4777-8777-777777770105'),
  ('88888888-8888-4888-8888-888888880104', '77777777-7777-4777-8777-777777770102'),
  ('88888888-8888-4888-8888-888888880104', '77777777-7777-4777-8777-777777770104'),
  ('88888888-8888-4888-8888-888888880105', '77777777-7777-4777-8777-777777770102'),
  ('88888888-8888-4888-8888-888888880105', '77777777-7777-4777-8777-777777770105'),
  -- Drop-Shoulder Graphic Tee
  ('88888888-8888-4888-8888-888888880201', '77777777-7777-4777-8777-777777770201'),
  ('88888888-8888-4888-8888-888888880201', '77777777-7777-4777-8777-777777770203'),
  ('88888888-8888-4888-8888-888888880202', '77777777-7777-4777-8777-777777770201'),
  ('88888888-8888-4888-8888-888888880202', '77777777-7777-4777-8777-777777770204'),
  ('88888888-8888-4888-8888-888888880203', '77777777-7777-4777-8777-777777770202'),
  ('88888888-8888-4888-8888-888888880203', '77777777-7777-4777-8777-777777770204'),
  ('88888888-8888-4888-8888-888888880204', '77777777-7777-4777-8777-777777770202'),
  ('88888888-8888-4888-8888-888888880204', '77777777-7777-4777-8777-777777770205')
ON CONFLICT (variant_id, option_value_id) DO NOTHING;

-- 8. Seed Driptonia custom storefront content row (for anon read & cross-store isolation tests)
INSERT INTO public.store_custom_content (store_id, schema_key, content)
VALUES (
  '22222222-2222-4222-8222-222222222201',
  'driptonia',
  '{"header":{"wordmark":"DRIPTONIA"}}'::jsonb
)
ON CONFLICT (store_id) DO NOTHING;

-- >>> SUPER USER
-- 9. Local super user: platform admin AND store owner in one login.
--    Owns its own Premium Store test store (super-test), so owner@'s stores and
--    the tests that rely on them are unchanged. It starts on the core theme:
--    pick Beauty Klub (or any theme) in /dashboard/theme, which fills in that
--    theme's default sections the same way it does for real merchants.
--    Idempotent: scripts/preview-super-user.ts re-runs this block on its own
--    (used after preview:copy-live, which wipes auth.users).
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change_token_new, email_change
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111100',
  'authenticated', 'authenticated',
  'super@pixeocommerce.local',
  extensions.crypt('PixeoLocalTest!2026', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Pixeo Local Super User"}'::jsonb,
  now(), now(), '', '', '', ''
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
) VALUES (
  '11111111-1111-4111-8111-111111111100',
  '11111111-1111-4111-8111-111111111100',
  '{"sub":"11111111-1111-4111-8111-111111111100","email":"super@pixeocommerce.local"}'::jsonb,
  'email',
  '11111111-1111-4111-8111-111111111100',
  now(), now(), now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (
  id, email, full_name, email_verified, is_admin, subscription_status, subscription_plan
) VALUES (
  '11111111-1111-4111-8111-111111111100',
  'super@pixeocommerce.local',
  'Pixeo Local Super User',
  true, true, 'active', 'premium-store'
)
ON CONFLICT (id) DO UPDATE SET
  is_admin = EXCLUDED.is_admin,
  email_verified = EXCLUDED.email_verified,
  subscription_status = EXCLUDED.subscription_status,
  subscription_plan = EXCLUDED.subscription_plan;

INSERT INTO public.stores (
  id, owner_id, name, subdomain, description, contact_email,
  currency, timezone, language, current_plan_name,
  status, public_status, billing_status, access_mode,
  onboarding_completed, custom_storefront_url, launched_at, published_at
) VALUES (
  '22222222-2222-4222-8222-222222222203',
  '11111111-1111-4111-8111-111111111100',
  'Super Test Store',
  'super-test',
  'Local test store for the super user (Premium Store, every theme unlocked)',
  'super@pixeocommerce.local',
  'GBP', 'gmt', 'en', 'premium-store',
  'active', 'active', 'active', 'public',
  true, NULL, now(), now()
)
ON CONFLICT (id) DO UPDATE SET
  owner_id = EXCLUDED.owner_id,
  current_plan_name = EXCLUDED.current_plan_name;

INSERT INTO public.store_theme_configs (
  id, store_id, theme_code, theme_settings, homepage_layout
) VALUES (
  '22222222-2222-4222-8222-222222222298',
  '22222222-2222-4222-8222-222222222203',
  'core',
  '{}'::jsonb,
  '{}'::jsonb
)
ON CONFLICT (store_id) DO NOTHING;

INSERT INTO public.categories (id, store_id, name, slug, sort_order, active) VALUES
  ('33333333-3333-4333-8333-333333333311', '22222222-2222-4222-8222-222222222203', 'Skincare', 'skincare', 1, true),
  ('33333333-3333-4333-8333-333333333312', '22222222-2222-4222-8222-222222222203', 'Makeup', 'makeup', 2, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (
  id, store_id, name, description, price, compare_at_price, stock,
  category_id, category, colors, sizes, active, status, visibility, featured, best_seller, new_arrival
) VALUES
  ('44444444-4444-4444-8444-444444444411', '22222222-2222-4222-8222-222222222203', 'Hydrating Glow Serum', 'Lightweight hyaluronic serum for daily hydration.', 24.00, NULL, 30, '33333333-3333-4333-8333-333333333311', 'Skincare', NULL, NULL, true, 'active', 'public', true, true, false),
  ('44444444-4444-4444-8444-444444444412', '22222222-2222-4222-8222-222222222203', 'Gentle Cream Cleanser', 'Soft cream cleanser that keeps skin comfortable.', 16.00, 20.00, 25, '33333333-3333-4333-8333-333333333311', 'Skincare', NULL, NULL, true, 'active', 'public', true, false, true),
  ('44444444-4444-4444-8444-444444444413', '22222222-2222-4222-8222-222222222203', 'Satin Lip Tint', 'Buildable satin-finish lip colour.', 14.00, NULL, 40, '33333333-3333-4333-8333-333333333312', 'Makeup', ARRAY['Rose','Berry'], NULL, true, 'active', 'public', false, true, false),
  ('44444444-4444-4444-8444-444444444414', '22222222-2222-4222-8222-222222222203', 'Soft Focus Blush', 'Blendable powder blush with a natural finish.', 18.00, NULL, 18, '33333333-3333-4333-8333-333333333312', 'Makeup', ARRAY['Peach','Pink'], NULL, true, 'active', 'public', false, false, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_categories (id, product_id, category_id) VALUES
  ('55555555-5555-4555-8555-555555555511', '44444444-4444-4444-8444-444444444411', '33333333-3333-4333-8333-333333333311'),
  ('55555555-5555-4555-8555-555555555512', '44444444-4444-4444-8444-444444444412', '33333333-3333-4333-8333-333333333311'),
  ('55555555-5555-4555-8555-555555555513', '44444444-4444-4444-8444-444444444413', '33333333-3333-4333-8333-333333333312'),
  ('55555555-5555-4555-8555-555555555514', '44444444-4444-4444-8444-444444444414', '33333333-3333-4333-8333-333333333312')
ON CONFLICT (id) DO NOTHING;
-- <<< SUPER USER
