import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const LIVE_PROJECT_REF = "lsfyeemzwegsakcosmxa";
const TEST_PROJECT_REF = "cxxejzrxeqydygwxpalz";

const dashboardDir = process.cwd();
const envPath = path.join(dashboardDir, ".env.preview.local");

if (!existsSync(envPath)) {
  console.error("[preview:reset] Missing .env.preview.local.");
  process.exit(1);
}

const previewEnv = dotenv.parse(readFileSync(envPath, "utf8"));
const sbUrl = previewEnv.NEXT_PUBLIC_SUPABASE_URL || "";

if (!sbUrl || sbUrl.includes(LIVE_PROJECT_REF) || !sbUrl.includes(TEST_PROJECT_REF)) {
  console.error(
    `[preview:reset] REFUSING TO RUN: Supabase URL must target ${TEST_PROJECT_REF} and never ${LIVE_PROJECT_REF}.`
  );
  process.exit(1);
}

const vaultPwPath = path.join(
  process.env.USERPROFILE || process.env.HOME || "",
  "AppData",
  "Roaming",
  "OpenBot",
  "agent-api-keys",
  ".vault",
  "agent-ed9980b8-a80d-4abd-b0a3-5ea959d1645c",
  "PIXEOCOMMERCE_TEST_DB_PASSWORD"
);

const dbPassword =
  process.env.PIXEOCOMMERCE_TEST_DB_PASSWORD ||
  (existsSync(vaultPwPath) ? readFileSync(vaultPwPath, "utf8").trim() : "");

if (!dbPassword) {
  console.error(
    "[preview:reset] Missing PIXEOCOMMERCE_TEST_DB_PASSWORD in env or OpenBot vault."
  );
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

function runPsql(args: string[]) {
  execFileSync(
    psql,
    [
      "-h",
      "aws-1-eu-west-2.pooler.supabase.com",
      "-p",
      "5432",
      "-U",
      `postgres.${TEST_PROJECT_REF}`,
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      ...args,
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        PGPASSWORD: dbPassword,
        PGSSLMODE: "require",
      },
    }
  );
}

console.log("[preview:reset] Wiping public objects + seeded auth data on pixeocommerce-test...");
runPsql([
  "-c",
  `
  DO $$
  DECLARE r RECORD;
  BEGIN
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
      EXECUTE 'DROP TABLE IF EXISTS public.' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;
    FOR r IN (SELECT viewname FROM pg_views WHERE schemaname = 'public') LOOP
      EXECUTE 'DROP VIEW IF EXISTS public.' || quote_ident(r.viewname) || ' CASCADE';
    END LOOP;
    FOR r IN (
      SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public'
    ) LOOP
      EXECUTE 'DROP FUNCTION IF EXISTS public.' || quote_ident(r.proname) || '(' || r.args || ') CASCADE';
    END LOOP;
    FOR r IN (
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON t.typnamespace = n.oid
      WHERE n.nspname = 'public' AND t.typtype IN ('e', 'c', 'd')
    ) LOOP
      EXECUTE 'DROP TYPE IF EXISTS public.' || quote_ident(r.typname) || ' CASCADE';
    END LOOP;
  END $$;
  DELETE FROM auth.users WHERE email LIKE '%@pixeocommerce.local';
  `,
]);

const migrationsDir = path.join(dashboardDir, "supabase", "migrations");
const migrationFiles = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

for (const file of migrationFiles) {
  console.log(`[preview:reset] Applying migration ${file}...`);
  runPsql(["-f", path.join(migrationsDir, file)]);
}

const seedPath = path.join(dashboardDir, "supabase", "seed.sql");
if (existsSync(seedPath)) {
  console.log("[preview:reset] Applying supabase/seed.sql...");
  runPsql(["-f", seedPath]);
  // The seed recreates super@ with its test password; this re-applies the
  // optional local PIXEOCOMMERCE_SUPER_USER_PASSWORD (gitignored) on top.
  execFileSync(process.execPath, ["--experimental-strip-types", path.join(dashboardDir, "scripts", "preview-super-user.ts")], {
    stdio: "inherit",
    cwd: dashboardDir,
  });
}

console.log("[preview:reset] Done.");
