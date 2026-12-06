import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const LIVE_PROJECT_REF = "lsfyeemzwegsakcosmxa";
const TEST_PROJECT_REF = "cxxejzrxeqydygwxpalz";
const dashboardDir = process.cwd();
const envPath = path.join(dashboardDir, ".env.preview.local");

if (!existsSync(envPath)) {
  console.error(
    "[preview] Missing .env.preview.local. Copy .env.preview.local.example and fill in pixeocommerce-test keys."
  );
  process.exit(1);
}

const previewEnv = dotenv.parse(readFileSync(envPath, "utf8"));
const sbUrl = previewEnv.NEXT_PUBLIC_SUPABASE_URL || "";

if (!sbUrl || sbUrl.includes(LIVE_PROJECT_REF) || !sbUrl.includes(TEST_PROJECT_REF)) {
  console.error(
    `[preview] REFUSING TO START: Supabase URL must target ${TEST_PROJECT_REF} and never ${LIVE_PROJECT_REF}.`
  );
  process.exit(1);
}
if (!previewEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY || !previewEnv.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("[preview] Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY in .env.preview.local.");
  process.exit(1);
}
for (const localEnvName of [".env.local", ".env"]) {
  const p = path.join(dashboardDir, localEnvName);
  if (existsSync(p) && readFileSync(p, "utf8").includes(LIVE_PROJECT_REF)) {
    console.error(`[preview] REFUSING TO START: ${localEnvName} references the live project (${LIVE_PROJECT_REF}).`);
    process.exit(1);
  }
}

const driptoniaDir =
  process.env.DRIPTONIA_DIR ||
  "D:\\SocialConnect (GoogleDrive)\\Websites\\Driptonia\\Frontend";

const children: ReturnType<typeof spawn>[] = [];

console.log(`[preview] Starting DashboardV2 on http://localhost:3000 (Supabase: ${sbUrl}) ...`);
children.push(
  spawn("npm", ["run", "dev"], {
    cwd: dashboardDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...previewEnv, PORT: "3000" },
  })
);

if (existsSync(path.join(driptoniaDir, "package.json"))) {
  console.log(`[preview] Starting Driptonia storefront on http://localhost:3001 ...`);
  children.push(
    spawn("npm", ["run", "dev", "--", "-p", "3001"], {
      cwd: driptoniaDir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        PORT: "3001",
        PIXEO_API_BASE: "http://localhost:3000/api/headless",
        NEXT_PUBLIC_PIXEO_API_BASE: "http://localhost:3000",
        PIXEO_STORE_ID:
          previewEnv.DRIPTONIA_STORE_ID || "22222222-2222-4222-8222-222222222201",
        NEXT_PUBLIC_PIXEO_STORE_ID:
          previewEnv.DRIPTONIA_STORE_ID || "22222222-2222-4222-8222-222222222201",
        DRIPTONIA_STORE_ID:
          previewEnv.DRIPTONIA_STORE_ID || "22222222-2222-4222-8222-222222222201",
      },
    })
  );
} else {
  console.warn(`[preview] Driptonia directory not found at ${driptoniaDir}.`);
}

const shutdown = () => {
  for (const c of children) {
    c.kill("SIGINT");
  }
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
