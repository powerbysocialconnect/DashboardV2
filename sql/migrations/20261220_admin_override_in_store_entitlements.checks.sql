-- Checks for 20261220_admin_override_in_store_entitlements.sql. One transaction, ROLLED BACK.
BEGIN;

-- One owner and one store per case.
CREATE TEMP TABLE _cases (tag text, store_plan text, override_plan text, override_state text,
                          want_slug text, want_max int, owner_id uuid DEFAULT gen_random_uuid(), store_id uuid DEFAULT gen_random_uuid());
INSERT INTO _cases (tag, store_plan, override_plan, override_state, want_slug, want_max) VALUES
  ('none',          NULL,            NULL,            NULL,      NULL,            0),
  ('unknown',       'pixeowelcome',  NULL,            NULL,      NULL,            0),
  ('site',          'basic-site',    NULL,            NULL,      'basic-site',    0),
  ('admin-plan',    'starter-store', NULL,            NULL,      'starter-store', 50),
  ('override',      NULL,            'starter-store', 'active',  'starter-store', 50),
  ('override-wins', 'basic-site',    'premium-store', 'active',  'premium-store', NULL),
  ('expired',       NULL,            'starter-store', 'expired', NULL,            0),
  ('revoked',       NULL,            'starter-store', 'revoked', NULL,            0);

INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-ent-' || owner_id || '@example.test' FROM _cases;

-- The baseline carries no plan rows, so add the ones these checks read.
INSERT INTO public.plans (slug, track, display_name, max_products)
VALUES ('starter-store', 'store', 'Entry Online Store', 50),
       ('basic-site', 'site', 'Entry Website', 0),
       ('premium-store', 'store', 'Premium Store', NULL)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz ' || tag, 'zz-' || tag || '-' || left(store_id::text, 8), owner_id, store_plan FROM _cases;

INSERT INTO public.admin_plan_override_audit (user_id, actor_id, action, plan_slug, expires_at, reason)
  SELECT owner_id, gen_random_uuid(), 'set', override_plan,
         CASE override_state WHEN 'expired' THEN now() - interval '1 day' ELSE now() + interval '30 days' END, 'check'
  FROM _cases WHERE override_plan IS NOT NULL;
INSERT INTO public.admin_plan_override_audit (user_id, actor_id, action, plan_slug, expires_at, reason)
  SELECT owner_id, gen_random_uuid(), 'revoke', override_plan, now() + interval '30 days', 'check'
  FROM _cases WHERE override_state = 'revoked';

DO $$
DECLARE c record; e record; saved boolean;
BEGIN
  FOR c IN SELECT * FROM _cases LOOP
    SELECT * INTO e FROM public.get_store_entitlements(c.store_id);
    IF e.plan_slug IS DISTINCT FROM c.want_slug OR e.max_products IS DISTINCT FROM c.want_max THEN
      RAISE EXCEPTION 'FAIL %: got % / %, want % / %', c.tag, e.plan_slug, e.max_products, c.want_slug, c.want_max;
    END IF;
    saved := true;
    BEGIN
      INSERT INTO public.products (store_id, name, price) VALUES (c.store_id, 'zz product', 1);
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'QUOTA_EXCEEDED:products%' THEN RAISE; END IF;
      saved := false;
    END;
    IF saved IS DISTINCT FROM (c.want_max IS DISTINCT FROM 0) THEN
      RAISE EXCEPTION 'FAIL %: product saved = %', c.tag, saved;
    END IF;
    RAISE NOTICE 'PASS %', c.tag;
  END LOOP;
END $$;

ROLLBACK;
