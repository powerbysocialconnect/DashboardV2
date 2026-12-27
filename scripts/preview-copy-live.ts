import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";

const CONFIRM_FLAG = "--confirm-copy-live-to-test";

// Refuse immediately, before reading any env file, key, or opening any connection.
if (process.env.NODE_TEST_CONTEXT) {
  console.error("[preview:copy-live] REFUSING TO RUN inside Node's test runner (NODE_TEST_CONTEXT is set).");
  process.exit(1);
}
if (!process.argv.slice(2).includes(CONFIRM_FLAG)) {
  console.error(
    `[preview:copy-live] REFUSING TO RUN without explicit flag ${CONFIRM_FLAG}. Use \`npm run preview:copy-live\` only when intentionally replacing the test database.`
  );
  process.exit(1);
}

const LIVE_REF = "lsfyeemzwegsakcosmxa";
const TEST_REF = "cxxejzrxeqydygwxpalz";
const SHARED_TEST_PASSWORD = process.env.PREVIEW_TEST_PASSWORD || "PixeoLocalTest!2026";

const dashboardDir = process.cwd();
const envPath = path.join(dashboardDir, ".env.preview.local");

if (!existsSync(envPath)) {
  console.error("[preview:copy-live] Missing .env.preview.local.");
  process.exit(1);
}

const previewEnv = dotenv.parse(readFileSync(envPath, "utf8"));
const targetSbUrl = previewEnv.NEXT_PUBLIC_SUPABASE_URL || "";
if (!targetSbUrl || targetSbUrl.includes(LIVE_REF) || !targetSbUrl.includes(TEST_REF)) {
  console.error(
    `[preview:copy-live] REFUSING TO RUN: target NEXT_PUBLIC_SUPABASE_URL must be ${TEST_REF} and never ${LIVE_REF}.`
  );
  process.exit(1);
}

const vaultDir = path.join(
  process.env.USERPROFILE || process.env.HOME || "",
  "AppData",
  "Roaming",
  "OpenBot",
  "agent-api-keys",
  ".vault",
  "agent-ed9980b8-a80d-4abd-b0a3-5ea959d1645c"
);

function readSecret(envKey: string, vaultFile: string): string {
  const fromEnv = process.env[envKey];
  if (fromEnv) return fromEnv.trim();
  const p = path.join(vaultDir, vaultFile);
  return existsSync(p) ? readFileSync(p, "utf8").trim() : "";
}

const liveDbUrlRaw = readSecret("SUPABASE_DATABASE_URL", "SUPABASE_DATABASE_URL");
const testDbPassword = readSecret("PIXEOCOMMERCE_TEST_DB_PASSWORD", "PIXEOCOMMERCE_TEST_DB_PASSWORD");

if (!liveDbUrlRaw || !liveDbUrlRaw.includes(LIVE_REF) || liveDbUrlRaw.includes(TEST_REF)) {
  console.error(
    `[preview:copy-live] REFUSING TO RUN: source SUPABASE_DATABASE_URL must target ${LIVE_REF} and never ${TEST_REF}.`
  );
  process.exit(1);
}
if (!testDbPassword) {
  console.error("[preview:copy-live] Missing PIXEOCOMMERCE_TEST_DB_PASSWORD.");
  process.exit(1);
}

const liveParsed = new URL(liveDbUrlRaw);
const liveHost = liveParsed.hostname;
const livePort = liveParsed.port || "5432";
const liveUser = decodeURIComponent(liveParsed.username);
const livePassword = decodeURIComponent(liveParsed.password);
const liveDatabase = liveParsed.pathname.replace(/^\//, "") || "postgres";

function findPsql(): string {
  if (process.env.PSQL_BIN) return process.env.PSQL_BIN;
  const candidates = [
    "C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe",
    "C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe",
    "psql",
  ];
  for (const c of candidates) {
    if (c === "psql" || existsSync(c)) return c;
  }
  return "psql";
}

const psql = findPsql();

function assertLiveReadOnly(): void {
  const showOut = execFileSync(
    psql,
    [
      "-h", liveHost, "-p", livePort, "-U", liveUser, "-d", liveDatabase,
      "-q", "-X", "-t", "-A", "-v", "ON_ERROR_STOP=1",
      "-c", "SET default_transaction_read_only = on",
      "-c", "SHOW default_transaction_read_only",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PGPASSWORD: livePassword, PGSSLMODE: "require" },
    }
  ).trim();
  if (showOut !== "on") {
    throw new Error(`[preview:copy-live] Live read-only check failed: expected 'on', got '${showOut}'.`);
  }

  let writeRejected = false;
  try {
    execFileSync(
      psql,
      [
        "-h", liveHost, "-p", livePort, "-U", liveUser, "-d", liveDatabase,
        "-q", "-X", "-t", "-A", "-v", "ON_ERROR_STOP=1",
        "-c", "BEGIN READ ONLY",
        "-c", "CREATE TEMP TABLE _ro_probe(a int)",
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, PGPASSWORD: livePassword, PGSSLMODE: "require" },
      }
    );
  } catch (err) {
    const stderr = (err as { stderr?: string })?.stderr || "";
    if (/read-only transaction/i.test(stderr)) {
      writeRejected = true;
    }
  }
  if (!writeRejected) {
    throw new Error("[preview:copy-live] Live read-only probe did not reject a write inside BEGIN READ ONLY; aborting.");
  }
}

function queryLiveJson(sql: string): Record<string, unknown>[] {
  const selectSql = `SELECT COALESCE(jsonb_agg(t), '[]'::jsonb)::text FROM (${sql}) t`;
  let out = "";
  try {
    out = execFileSync(
      psql,
      [
        "-h", liveHost, "-p", livePort, "-U", liveUser, "-d", liveDatabase,
        "-q", "-X", "-t", "-A", "-v", "ON_ERROR_STOP=1",
        "-c", "BEGIN READ ONLY",
        "-c", selectSql,
        "-c", "COMMIT",
      ],
      {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        env: {
          ...process.env,
          PGPASSWORD: livePassword,
          PGSSLMODE: "require",
          PGOPTIONS: "-c default_transaction_read_only=on",
        },
      }
    );
  } catch {
    throw new Error("[preview:copy-live] Read-only query against live source failed.");
  }
  const trimmed = out.trim();
  if (!trimmed) return [];
  try {
    return JSON.parse(trimmed) as Record<string, unknown>[];
  } catch {
    throw new Error("[preview:copy-live] Failed to parse JSON from live read-only query.");
  }
}

function runTestPsql(args: string[]): string {
  try {
    return execFileSync(
      psql,
      [
        "-h",
        "aws-1-eu-west-2.pooler.supabase.com",
        "-p",
        "5432",
        "-U",
        `postgres.${TEST_REF}`,
        "-d",
        "postgres",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        ...args,
      ],
      {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, PGPASSWORD: testDbPassword, PGSSLMODE: "require" },
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const stderr = (err as { stderr?: string })?.stderr || "";
    throw new Error(`[preview:copy-live] Target DB command failed: ${stderr || msg}`);
  }
}

function dollarQuote(text: string): string {
  let tag = `pxc_${randomBytes(6).toString("hex")}`;
  while (text.includes(`$${tag}$`)) {
    tag = `pxc_${randomBytes(6).toString("hex")}`;
  }
  return `$${tag}$${text}$${tag}$`;
}

function buildPopulateInserts(table: string, rows: Record<string, unknown>[], conflictCol?: string): string {
  if (rows.length === 0) return "";
  const jsonText = JSON.stringify(rows);
  const dq = dollarQuote(jsonText);
  const conflict = conflictCol ? ` ON CONFLICT ("${conflictCol}") DO NOTHING` : "";
  return `INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table}, ${dq}::jsonb)${conflict};\n`;
}

const EMAIL_IN_TEXT_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
function scrubFreeTextEmails(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(EMAIL_IN_TEXT_RE, (m) =>
      m.endsWith("@test.pixeocommerce.local") ? m : "redacted@test.pixeocommerce.local"
    );
  }
  if (Array.isArray(value)) return value.map(scrubFreeTextEmails);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = scrubFreeTextEmails(v);
    }
    return out;
  }
  return value;
}

const SKIPPED_TABLES = [
  "admin_audit_logs",
  "admin_plan_override_audit",
  "admin_thread_flags",
  "magic_link_tokens",
  "store_access_secrets",
  "store_admin_actions",
  "store_events",
  "store_provisioning_jobs",
  "store_status_history",
  "store_usage_alerts",
  "storefront_unlock_attempts",
  "stripe_webhook_events",
  "subscription_events",
  "webhook_events",
  "site_purge_jobs",
  "waiting_list",
  "vision_forms",
  "kit_files",
  "addon_purchases",
  "one_time_purchases",
  "headless_templates",
  "headless_template_versions",
];

const COPY_AS_IS_TABLES = [
  "plans",
  "plan_limits",
  "template_categories",
  "templates",
];

const STORE_CHILD_TABLES = [
  "store_theme_configs",
  "store_pages",
  "store_custom_content",
  "store_onboarding_tasks",
  "store_usage_credits",
  "store_usage_daily",
  "categories",
];

const PRODUCT_CHILD_TABLES = [
  "product_categories",
  "product_option_groups",
  "product_option_values",
  "product_variants",
  "product_variant_options",
  "shipping_methods",
];

const ALL_COPIED_PUBLIC_TABLES = [
  ...COPY_AS_IS_TABLES,
  "profiles",
  "stores",
  ...STORE_CHILD_TABLES,
  "store_domains",
  "store_billing_settings",
  "products",
  ...PRODUCT_CHILD_TABLES,
  "discounts",
  "customers",
  "customer_addresses",
  "orders",
  "order_items",
  "contact_messages",
  "project_notes",
];

const tempDir = mkdtempSync(path.join(os.tmpdir(), "pxc-copy-live-"));

try {
  console.log("[preview:copy-live] Verifying live read-only session...");
  assertLiveReadOnly();
  console.log("[preview:copy-live] Reading live data (read-only)...");

  const profilesRaw = queryLiveJson("SELECT * FROM public.profiles ORDER BY created_at NULLS LAST, id");
  const authUsersRaw = queryLiveJson("SELECT id, created_at, updated_at FROM auth.users ORDER BY created_at NULLS LAST, id");

  const adminSet = new Set(profilesRaw.filter((p) => p.is_admin === true).map((p) => String(p.id)));

  let adminIdx = 0;
  let ownerIdx = 0;
  const emailById = new Map<string, string>();
  const nameById = new Map<string, string>();
  const loginList: { id: string; email: string; role: string }[] = [];

  for (const u of authUsersRaw) {
    const id = String(u.id);
    const isAdmin = adminSet.has(id);
    const email = isAdmin
      ? `admin-${++adminIdx}@test.pixeocommerce.local`
      : `owner-${++ownerIdx}@test.pixeocommerce.local`;
    const name = isAdmin ? `Test Admin ${adminIdx}` : `Test Owner ${ownerIdx}`;
    emailById.set(id, email);
    nameById.set(id, name);
    loginList.push({ id, email, role: isAdmin ? "admin" : "owner" });
  }

  let sqlOut = "BEGIN;\n";

  // Wipe target public data (keep baseline structure) + auth.users
  sqlOut += `TRUNCATE TABLE
    public.order_items, public.orders, public.customer_addresses, public.customers,
    public.contact_messages, public.project_notes,
    public.product_variant_options, public.product_variants, public.product_option_values, public.product_option_groups,
    public.product_categories, public.products, public.categories,
    public.shipping_methods, public.discounts,
    public.store_usage_daily, public.store_usage_credits, public.store_onboarding_tasks,
    public.store_billing_settings, public.store_domains, public.store_custom_content,
    public.store_pages, public.store_theme_configs, public.stores,
    public.templates, public.template_categories, public.plan_limits, public.plans,
    public.profiles
    RESTART IDENTITY CASCADE;\n`;
  sqlOut += "DELETE FROM auth.users;\n";

  for (const t of COPY_AS_IS_TABLES) {
    const rows = queryLiveJson(`SELECT * FROM public.${t}`).map((r) => scrubFreeTextEmails(r) as Record<string, unknown>);
    sqlOut += buildPopulateInserts(`public.${t}`, rows);
  }

  // auth.users + auth.identities (no sessions, refresh_tokens or MFA factors)
  for (const u of authUsersRaw) {
    const id = String(u.id);
    const email = emailById.get(id)!;
    const fullName = nameById.get(id)!;
    const idDq = dollarQuote(id);
    const emailDq = dollarQuote(email);
    const pwDq = dollarQuote(SHARED_TEST_PASSWORD);
    const metaDq = dollarQuote(JSON.stringify({ full_name: fullName }));
    const identDq = dollarQuote(JSON.stringify({ sub: id, email }));
    sqlOut += `INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', ${idDq}::uuid,
      'authenticated', 'authenticated', ${emailDq},
      extensions.crypt(${pwDq}, extensions.gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      ${metaDq}::jsonb,
      COALESCE(${dollarQuote(String(u.created_at || ""))}::timestamptz, now()),
      COALESCE(${dollarQuote(String(u.updated_at || ""))}::timestamptz, now()),
      '', '', '', ''
    );\n`;
    sqlOut += `INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      ${idDq}::uuid, ${idDq}::uuid, ${identDq}::jsonb, 'email', ${idDq}, now(), now(), now()
    ) ON CONFLICT DO NOTHING;\n`;
  }

  // profiles (anonymised + stripped)
  const profilesClean = profilesRaw.map((p) => {
    const id = String(p.id);
    return scrubFreeTextEmails({
      ...p,
      email: emailById.get(id) ?? `owner-${++ownerIdx}@test.pixeocommerce.local`,
      full_name: nameById.get(id) ?? `Test Owner ${ownerIdx}`,
      phone: null,
      avatar_url: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
    }) as Record<string, unknown>;
  });
  sqlOut += buildPopulateInserts("public.profiles", profilesClean, "id");

  // stores (strip secrets, custom_domain, custom_storefront_url)
  const storesRaw = queryLiveJson("SELECT * FROM public.stores");
  const storesClean = storesRaw.map((s) =>
    scrubFreeTextEmails({
      ...s,
      stripe_account_id: null,
      stripe_connected: false,
      contact_email: "owner@test.pixeocommerce.local",
      pause_note_private: null,
      disabled_note_private: null,
      custom_domain: null,
      domain_verified: false,
      custom_storefront_url: null,
    }) as Record<string, unknown>
  );
  sqlOut += buildPopulateInserts("public.stores", storesClean);

  for (const t of STORE_CHILD_TABLES) {
    const rows = queryLiveJson(`SELECT * FROM public.${t}`).map((r) => scrubFreeTextEmails(r) as Record<string, unknown>);
    sqlOut += buildPopulateInserts(`public.${t}`, rows);
  }

  // store_domains (strip verification / DNS tokens)
  const domainsClean = queryLiveJson("SELECT * FROM public.store_domains").map((d) => ({
    ...d,
    vercel_verification: null,
    dns_records: null,
    last_error: null,
  }));
  sqlOut += buildPopulateInserts("public.store_domains", domainsClean);

  // store_billing_settings (strip stripe_subscription_id)
  const billingClean = queryLiveJson("SELECT * FROM public.store_billing_settings").map((b) => ({
    ...b,
    stripe_subscription_id: null,
  }));
  sqlOut += buildPopulateInserts("public.store_billing_settings", billingClean);

  // products (strip stripe_* and connected_stripe_*; temporarily bypass quota trigger for historical rows)
  const productsClean = queryLiveJson("SELECT * FROM public.products").map((p) =>
    scrubFreeTextEmails({
      ...p,
      stripe_product_id: null,
      stripe_price_id: null,
      connected_stripe_product_id: null,
      connected_stripe_price_id: null,
      connected_stripe_products: null,
      stripe_products: null,
    }) as Record<string, unknown>
  );
  sqlOut += "ALTER TABLE public.products DISABLE TRIGGER USER;\n";
  sqlOut += buildPopulateInserts("public.products", productsClean);
  sqlOut += "ALTER TABLE public.products ENABLE TRIGGER USER;\n";

  for (const t of PRODUCT_CHILD_TABLES) {
    const rows = queryLiveJson(`SELECT * FROM public.${t}`).map((r) => scrubFreeTextEmails(r) as Record<string, unknown>);
    sqlOut += buildPopulateInserts(`public.${t}`, rows);
  }

  // discounts (strip stripe_coupon_id)
  const discountsClean = queryLiveJson("SELECT * FROM public.discounts").map((d) =>
    scrubFreeTextEmails({
      ...d,
      stripe_coupon_id: null,
    }) as Record<string, unknown>
  );
  sqlOut += buildPopulateInserts("public.discounts", discountsClean);

  // customers & customer_addresses (anonymised)
  const customersClean = queryLiveJson("SELECT * FROM public.customers ORDER BY created_at NULLS LAST, id").map(
    (c, idx) => ({
      ...c,
      name: `Test Customer ${idx + 1}`,
      email: `customer-${idx + 1}@test.pixeocommerce.local`,
      phone: "+440000000000",
      address: { line1: `${idx + 1} Test Street`, city: "London", postal_code: "SW1A 1AA", country: "GB" },
      managed_addresses: [],
    })
  );
  sqlOut += buildPopulateInserts("public.customers", customersClean);

  const addressesClean = queryLiveJson("SELECT * FROM public.customer_addresses ORDER BY created_at NULLS LAST, id").map(
    (a, idx) => ({
      ...a,
      firstname: "Test",
      lastname: `Customer ${idx + 1}`,
      company: null,
      address1: `${idx + 1} Test Street`,
      address2: null,
      city: "London",
      state: "London",
      postalcode: "SW1A 1AA",
      country: "GB",
      phone: "+440000000000",
    })
  );
  sqlOut += buildPopulateInserts("public.customer_addresses", addressesClean);

  // orders & order_items (anonymised + stripped, totals/statuses kept)
  const ordersClean = queryLiveJson("SELECT * FROM public.orders ORDER BY created_at NULLS LAST, id").map(
    (o, idx) => ({
      ...o,
      address: {
        name: `Test Customer ${idx + 1}`,
        email: `customer-${idx + 1}@test.pixeocommerce.local`,
        line1: `${idx + 1} Test Street`,
        city: "London",
        postal_code: "SW1A 1AA",
        country: "GB",
      },
      stripe_session_id: null,
      stripe_payment_intent_id: null,
      tracking_number: null,
      tracking_url: null,
      fulfillment_notes: null,
      status_token: `test-status-${String(o.id)}`,
    })
  );
  sqlOut += buildPopulateInserts("public.orders", ordersClean);

  const orderItems = queryLiveJson("SELECT * FROM public.order_items");
  sqlOut += buildPopulateInserts("public.order_items", orderItems);

  // contact_messages & project_notes (anonymised)
  const contactClean = queryLiveJson("SELECT * FROM public.contact_messages ORDER BY created_at NULLS LAST, id").map(
    (m, idx) => ({
      ...m,
      first_name: "Test",
      last_name: `Visitor ${idx + 1}`,
      email: `visitor-${idx + 1}@test.pixeocommerce.local`,
      company: null,
      subject: `Sample subject ${idx + 1}`,
      message: `Sample message ${idx + 1}`,
    })
  );
  sqlOut += buildPopulateInserts("public.contact_messages", contactClean);

  const notesClean = queryLiveJson("SELECT * FROM public.project_notes ORDER BY created_at NULLS LAST, id").map(
    (n, idx) => ({
      ...n,
      vision_form_id: null,
      message: `Sample message ${idx + 1}`,
      attachment_url: null,
    })
  );
  sqlOut += buildPopulateInserts("public.project_notes", notesClean);

  // In-transaction leak scan BEFORE COMMIT (any failure rolls back the entire load!)
  sqlOut += `
DO $$
DECLARE
  cnt integer;
BEGIN
  SELECT COUNT(*) INTO cnt FROM auth.users WHERE email NOT LIKE '%@test.pixeocommerce.local';
  IF cnt > 0 THEN RAISE EXCEPTION 'LEAK_SCAN_FAILED: auth.users non-test email count=%', cnt; END IF;
  ${ALL_COPIED_PUBLIC_TABLES.map((t) => `
  SELECT COUNT(*) INTO cnt FROM public.${t} t
  WHERE replace(row_to_json(t)::text, '@test.pixeocommerce.local', '') ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}';
  IF cnt > 0 THEN RAISE EXCEPTION 'LEAK_SCAN_FAILED: public.${t} leaked email count=%', cnt; END IF;
  SELECT COUNT(*) INTO cnt FROM public.${t} t
  WHERE row_to_json(t)::text ~ '\\m(acct_|cus_|sk_(live|test)_|pk_live_|whsec_|rk_)[A-Za-z0-9]';
  IF cnt > 0 THEN RAISE EXCEPTION 'LEAK_SCAN_FAILED: public.${t} leaked secret token count=%', cnt; END IF;
  SELECT COUNT(*) INTO cnt FROM public.${t} t
  WHERE regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(row_to_json(t)::text, 'https?://[^"''[:space:]]+', '', 'gi'),
        '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '', 'gi'
      ),
      '[0-9]{4}-[0-9]{2}-[0-9]{2}([T ][0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?([+-][0-9:]+|Z)?)?', '', 'g'
    ),
    '\\+440000000000', '', 'g'
  ) ~ '(\\+?[0-9](?:[0-9 ()-]*[0-9]){9,})';
  IF cnt > 0 THEN RAISE EXCEPTION 'LEAK_SCAN_FAILED: public.${t} leaked phone-like pattern count=%', cnt; END IF;`).join("\n")}
  ${SKIPPED_TABLES.map((t) => `
  SELECT COUNT(*) INTO cnt FROM public.${t};
  IF cnt > 0 THEN RAISE EXCEPTION 'LEAK_SCAN_FAILED: skipped table public.${t} has % rows', cnt; END IF;`).join("\n")}
  RAISE NOTICE 'LEAK_SCAN_PASSED: 0 emails, 0 tokens, 0 phones, 0 skipped-table rows across % tables.', ${ALL_COPIED_PUBLIC_TABLES.length};
END $$;
COMMIT;\n`;

  const dumpFile = path.join(tempDir, "copy-live-sanitized.sql");
  writeFileSync(dumpFile, sqlOut, "utf8");

  console.log("[preview:copy-live] Loading sanitized snapshot & running in-tx leak scan on pixeocommerce-test...");
  const loadOut = runTestPsql(["-f", dumpFile]);
  for (const line of loadOut.split(/\r?\n/)) {
    if (line.includes("LEAK_SCAN_")) console.log(line);
  }

  console.log(`[preview:copy-live] Prepared ${loginList.length} anonymized logins (save via OpenBot API key PIXEOCOMMERCE_TEST_LOGINS).`);

  // Run .checks.sql scripts on test project
  const migrationsDir = path.join(dashboardDir, "sql", "migrations");
  if (existsSync(migrationsDir)) {
    const checkFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".checks.sql"))
      .sort();
    for (const f of checkFiles) {
      console.log(`[preview:copy-live] Running checks: ${f}...`);
      const chkOut = runTestPsql(["-f", path.join(migrationsDir, f)]);
      for (const line of chkOut.split(/\r?\n/)) {
        if (line.includes("NOTICE:")) console.log(line);
      }
    }
  }

  // The copy wipes auth.users; re-create the local super user (TEST only,
  // after COMMIT so the leak scan above only ever sees copied data).
  execFileSync(process.execPath, ["--experimental-strip-types", path.join(dashboardDir, "scripts", "preview-super-user.ts")], {
    stdio: "inherit",
    cwd: dashboardDir,
  });

  // Seed the switched-off fixture store used by tests/domains/store-state.test.mts (B8 anon RLS).
  // Kept after COMMIT so the leak scan above only ever sees copied data.
  runTestPsql([
    "-c",
    `
    DO $$
    DECLARE
      v_owner uuid;
      v_store uuid;
    BEGIN
      SELECT id INTO v_owner FROM public.profiles WHERE email LIKE '%@test.pixeocommerce.local' ORDER BY email LIMIT 1;
      IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Cannot seed rls-switched-off-test: no @test.pixeocommerce.local profile found.';
      END IF;
      SELECT id INTO v_store FROM public.stores WHERE subdomain = 'rls-switched-off-test';
      IF v_store IS NULL THEN
        INSERT INTO public.stores (owner_id, name, subdomain, public_status, is_disabled, billing_status, currency, unlimited_items)
        VALUES (v_owner, 'RLS Switched Off Test', 'rls-switched-off-test', 'paused_full', true, 'active', 'GBP', true)
        RETURNING id INTO v_store;
      ELSE
        UPDATE public.stores
        SET public_status = 'paused_full', is_disabled = true, billing_status = 'active', unlimited_items = true
        WHERE id = v_store;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.products WHERE store_id = v_store AND status = 'active' AND active = true
      ) THEN
        INSERT INTO public.products (store_id, name, handle, price, stock, status, active, item_type)
        VALUES (v_store, 'Hidden Test Product', 'hidden-test-product', 10, 5, 'active', true, 'physical');
      END IF;
    END $$;
    `,
  ]);

  console.log("[preview:copy-live] Complete: 0 leaks, all checks passed.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
