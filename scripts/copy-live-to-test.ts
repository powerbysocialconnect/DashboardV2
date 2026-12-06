import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";

const LIVE_REF = "lsfyeemzwegsakcosmxa";
const TEST_REF = "cxxejzrxeqydygwxpalz";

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

const liveDbUrl = readSecret("SUPABASE_DATABASE_URL", "SUPABASE_DATABASE_URL");
const testDbPassword = readSecret("PIXEOCOMMERCE_TEST_DB_PASSWORD", "PIXEOCOMMERCE_TEST_DB_PASSWORD");

if (!liveDbUrl || !liveDbUrl.includes(LIVE_REF) || liveDbUrl.includes(TEST_REF)) {
  console.error(
    `[preview:copy-live] REFUSING TO RUN: source SUPABASE_DATABASE_URL must target ${LIVE_REF} and never ${TEST_REF}.`
  );
  process.exit(1);
}
if (!testDbPassword) {
  console.error("[preview:copy-live] Missing PIXEOCOMMERCE_TEST_DB_PASSWORD.");
  process.exit(1);
}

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

function queryLiveJson(sql: string): Record<string, unknown>[] {
  const wrapped = `SET default_transaction_read_only = on; BEGIN READ ONLY; SELECT COALESCE(json_agg(t), '[]'::json)::text FROM (${sql}) t; COMMIT;`;
  const out = execFileSync(psql, [liveDbUrl, "-X", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", wrapped], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, PGOPTIONS: "-c default_transaction_read_only=on" },
  });
  const lines = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("["));
  return lines.length > 0 ? (JSON.parse(lines[lines.length - 1]) as Record<string, unknown>[]) : [];
}

function runTestPsql(args: string[]): string {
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
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (Array.isArray(val)) {
    if (val.length === 0) return "ARRAY[]::text[]";
    return `ARRAY[${val.map((v) => sqlLiteral(String(v))).join(",")}]::text[]`;
  }
  if (typeof val === "object") {
    return `${sqlLiteral(JSON.stringify(val))}::jsonb`;
  }
  const s = String(val);
  return `'${s.replace(/'/g, "''")}'`;
}

function buildInserts(table: string, rows: Record<string, unknown>[], conflictCol?: string): string {
  if (rows.length === 0) return "";
  const cols = Object.keys(rows[0]);
  const colList = cols.map((c) => `"${c}"`).join(", ");
  const stmts = rows.map((row) => {
    const vals = cols.map((c) => sqlLiteral(row[c])).join(", ");
    const conflict = conflictCol ? ` ON CONFLICT ("${conflictCol}") DO NOTHING` : "";
    return `INSERT INTO ${table} (${colList}) VALUES (${vals})${conflict};`;
  });
  return stmts.join("\n") + "\n";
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

const tempDir = mkdtempSync(path.join(os.tmpdir(), "pxc-copy-live-"));

try {
  console.log("[preview:copy-live] Reading live data (read-only)...");

  const profilesRaw = queryLiveJson("SELECT * FROM public.profiles ORDER BY created_at NULLS LAST, id");
  const authUsersRaw = queryLiveJson("SELECT id, created_at, updated_at FROM auth.users ORDER BY created_at NULLS LAST, id");

  const adminSet = new Set(profilesRaw.filter((p) => p.is_admin === true).map((p) => String(p.id)));
  const sharedPassword = `PreviewCopy-${randomBytes(9).toString("base64url")}!26`;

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

  let sqlOut = "BEGIN;\nSET LOCAL session_replication_role = 'origin';\n";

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
    const rows = queryLiveJson(`SELECT * FROM public.${t}`);
    sqlOut += buildInserts(`public.${t}`, rows);
  }

  // auth.users (no identities, sessions, refresh_tokens or MFA factors)
  for (const u of authUsersRaw) {
    const id = String(u.id);
    const email = emailById.get(id)!;
    const fullName = nameById.get(id)!;
    sqlOut += `INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', ${sqlLiteral(id)}::uuid,
      'authenticated', 'authenticated', ${sqlLiteral(email)},
      extensions.crypt(${sqlLiteral(sharedPassword)}, extensions.gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      ${sqlLiteral({ full_name: fullName })},
      COALESCE(${sqlLiteral(u.created_at)}::timestamptz, now()),
      COALESCE(${sqlLiteral(u.updated_at)}::timestamptz, now()),
      '', '', '', ''
    );\n`;
  }

  // profiles (anonymised + stripped)
  const profilesClean = profilesRaw.map((p) => {
    const id = String(p.id);
    return {
      ...p,
      email: emailById.get(id) ?? `owner-${++ownerIdx}@test.pixeocommerce.local`,
      full_name: nameById.get(id) ?? `Test Owner ${ownerIdx}`,
      phone: null,
      avatar_url: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
    };
  });
  sqlOut += buildInserts("public.profiles", profilesClean, "id");

  // stores (strip secrets)
  const storesRaw = queryLiveJson("SELECT * FROM public.stores");
  const storesClean = storesRaw.map((s) => ({
    ...s,
    stripe_account_id: null,
    stripe_connected: false,
    contact_email: "owner@test.pixeocommerce.local",
    pause_note_private: null,
    disabled_note_private: null,
  }));
  sqlOut += buildInserts("public.stores", storesClean);

  for (const t of STORE_CHILD_TABLES) {
    const rows = queryLiveJson(`SELECT * FROM public.${t}`);
    sqlOut += buildInserts(`public.${t}`, rows);
  }

  // store_domains (strip verification / DNS tokens)
  const domainsClean = queryLiveJson("SELECT * FROM public.store_domains").map((d) => ({
    ...d,
    vercel_verification: null,
    dns_records: null,
    last_error: null,
  }));
  sqlOut += buildInserts("public.store_domains", domainsClean);

  // store_billing_settings (strip stripe_subscription_id)
  const billingClean = queryLiveJson("SELECT * FROM public.store_billing_settings").map((b) => ({
    ...b,
    stripe_subscription_id: null,
  }));
  sqlOut += buildInserts("public.store_billing_settings", billingClean);

  // products (strip stripe_* and connected_stripe_*)
  const productsClean = queryLiveJson("SELECT * FROM public.products").map((p) => ({
    ...p,
    stripe_product_id: null,
    stripe_price_id: null,
    connected_stripe_product_id: null,
    connected_stripe_price_id: null,
    connected_stripe_products: null,
    stripe_products: null,
  }));
  sqlOut += buildInserts("public.products", productsClean);

  for (const t of PRODUCT_CHILD_TABLES) {
    const rows = queryLiveJson(`SELECT * FROM public.${t}`);
    sqlOut += buildInserts(`public.${t}`, rows);
  }

  // discounts (strip stripe_coupon_id)
  const discountsClean = queryLiveJson("SELECT * FROM public.discounts").map((d) => ({
    ...d,
    stripe_coupon_id: null,
  }));
  sqlOut += buildInserts("public.discounts", discountsClean);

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
  sqlOut += buildInserts("public.customers", customersClean);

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
  sqlOut += buildInserts("public.customer_addresses", addressesClean);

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
  sqlOut += buildInserts("public.orders", ordersClean);

  const orderItems = queryLiveJson("SELECT * FROM public.order_items");
  sqlOut += buildInserts("public.order_items", orderItems);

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
  sqlOut += buildInserts("public.contact_messages", contactClean);

  const notesClean = queryLiveJson("SELECT * FROM public.project_notes ORDER BY created_at NULLS LAST, id").map(
    (n, idx) => ({
      ...n,
      message: `Sample message ${idx + 1}`,
      attachment_url: null,
    })
  );
  sqlOut += buildInserts("public.project_notes", notesClean);

  sqlOut += "COMMIT;\n";

  const dumpFile = path.join(tempDir, "copy-live-sanitized.sql");
  writeFileSync(dumpFile, sqlOut, "utf8");

  console.log("[preview:copy-live] Loading sanitized snapshot into pixeocommerce-test...");
  runTestPsql(["-f", dumpFile]);

  // Save anonymized test logins to OpenBot vault (never in chat or git)
  if (existsSync(vaultDir)) {
    writeFileSync(
      path.join(vaultDir, "PIXEOCOMMERCE_TEST_COPY_LOGINS"),
      JSON.stringify({ password: sharedPassword, users: loginList }, null, 2),
      "utf8"
    );
  }

  // Leak scan
  console.log("[preview:copy-live] Running leak scan...");
  const leakQuery = `
    SELECT 'bad_email_auth' AS check_name, COUNT(*)::int AS cnt FROM auth.users WHERE email NOT LIKE '%@test.pixeocommerce.local'
    UNION ALL
    SELECT 'bad_email_profiles', COUNT(*)::int FROM public.profiles WHERE email NOT LIKE '%@test.pixeocommerce.local'
    UNION ALL
    SELECT 'bad_email_customers', COUNT(*)::int FROM public.customers WHERE email NOT LIKE '%@test.pixeocommerce.local'
    UNION ALL
    SELECT 'bad_email_contact', COUNT(*)::int FROM public.contact_messages WHERE email NOT LIKE '%@test.pixeocommerce.local'
    UNION ALL
    SELECT 'bad_email_stores', COUNT(*)::int FROM public.stores WHERE contact_email IS NOT NULL AND contact_email NOT LIKE '%@test.pixeocommerce.local'
    UNION ALL
    SELECT 'secret_tokens_stores', COUNT(*)::int FROM public.stores WHERE row_to_json(stores)::text ~ '(acct_|cus_|sk_|pk_live|whsec_|rk_)'
    UNION ALL
    SELECT 'secret_tokens_products', COUNT(*)::int FROM public.products WHERE row_to_json(products)::text ~ '(acct_|cus_|sk_|pk_live|whsec_|rk_)'
    UNION ALL
    SELECT 'secret_tokens_orders', COUNT(*)::int FROM public.orders WHERE row_to_json(orders)::text ~ '(acct_|cus_|sk_|pk_live|whsec_|rk_)'
    UNION ALL
    SELECT 'secret_tokens_profiles', COUNT(*)::int FROM public.profiles WHERE row_to_json(profiles)::text ~ '(acct_|cus_|sk_|pk_live|whsec_|rk_)'
    UNION ALL
    SELECT 'secret_tokens_discounts', COUNT(*)::int FROM public.discounts WHERE row_to_json(discounts)::text ~ '(acct_|cus_|sk_|pk_live|whsec_|rk_)'
    UNION ALL
    ${SKIPPED_TABLES.map((t) => `SELECT 'skipped_${t}', COUNT(*)::int FROM public.${t}`).join("\n    UNION ALL\n    ")};
  `;
  const leakOut = runTestPsql(["-t", "-A", "-c", leakQuery]);
  const failures: string[] = [];
  for (const line of leakOut.split(/\r?\n/).filter(Boolean)) {
    const [name, cntStr] = line.split("|");
    const cnt = Number(cntStr);
    console.log(`  [leak-scan] ${name}: ${cnt}`);
    if (cnt !== 0) failures.push(`${name}=${cnt}`);
  }
  if (failures.length > 0) {
    throw new Error(`Leak scan FAILED: ${failures.join(", ")}`);
  }

  // Run .checks.sql scripts on test project
  const migrationsDir = path.join(dashboardDir, "sql", "migrations");
  if (existsSync(migrationsDir)) {
    const checkFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".checks.sql"))
      .sort();
    for (const f of checkFiles) {
      console.log(`[preview:copy-live] Running checks: ${f}...`);
      runTestPsql(["-f", path.join(migrationsDir, f)]);
    }
  }

  console.log("[preview:copy-live] Complete: 0 leaks, all checks passed.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
