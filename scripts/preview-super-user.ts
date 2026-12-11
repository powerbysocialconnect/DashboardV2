// Re-applies only the "SUPER USER" block of supabase/seed.sql on pixeocommerce-test.
// preview:reset already runs it as part of the full seed; preview:copy-live calls
// this after its load because the copy wipes auth.users. The block is idempotent.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const LIVE_PROJECT_REF = "lsfyeemzwegsakcosmxa";
const TEST_PROJECT_REF = "cxxejzrxeqydygwxpalz";
const START_MARKER = "-- >>> SUPER USER";
const END_MARKER = "-- <<< SUPER USER";

const dashboardDir = process.cwd();
const envPath = path.join(dashboardDir, ".env.preview.local");

if (!existsSync(envPath)) {
  console.error("[preview:super-user] Missing .env.preview.local.");
  process.exit(1);
}

const previewEnv = dotenv.parse(readFileSync(envPath, "utf8"));
const sbUrl = previewEnv.NEXT_PUBLIC_SUPABASE_URL || "";

if (!sbUrl || sbUrl.includes(LIVE_PROJECT_REF) || !sbUrl.includes(TEST_PROJECT_REF)) {
  console.error(
    `[preview:super-user] REFUSING TO RUN: Supabase URL must target ${TEST_PROJECT_REF} and never ${LIVE_PROJECT_REF}.`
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
  console.error("[preview:super-user] Missing PIXEOCOMMERCE_TEST_DB_PASSWORD in env or OpenBot vault.");
  process.exit(1);
}

const seed = readFileSync(path.join(dashboardDir, "supabase", "seed.sql"), "utf8");
const start = seed.indexOf(START_MARKER);
const end = seed.indexOf(END_MARKER);
if (start < 0 || end < 0 || end <= start) {
  console.error("[preview:super-user] SUPER USER block markers not found in supabase/seed.sql.");
  process.exit(1);
}
const block = seed.slice(start, end + END_MARKER.length);

function findPsql(): string {
  if (process.env.PSQL_BIN) return process.env.PSQL_BIN;
  for (const c of [
    "C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe",
    "C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe",
  ]) {
    if (existsSync(c)) return c;
  }
  return "psql";
}

console.log("[preview:super-user] Applying the super user block on pixeocommerce-test...");
execFileSync(
  findPsql(),
  [
    "-h", "aws-1-eu-west-2.pooler.supabase.com",
    "-p", "5432",
    "-U", `postgres.${TEST_PROJECT_REF}`,
    "-d", "postgres",
    "-v", "ON_ERROR_STOP=1",
    "--single-transaction",
    "-f", "-",
  ],
  {
    input: block,
    stdio: ["pipe", "inherit", "inherit"],
    env: { ...process.env, PGPASSWORD: dbPassword, PGSSLMODE: "require" },
  }
);
console.log("[preview:super-user] Done: super@pixeocommerce.local (admin + owner of super-test, Premium Store).");
