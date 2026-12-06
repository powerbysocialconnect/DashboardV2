// Migration rehearsal: reset the LOCAL database from baseline + migrations, then run the full suite.
// Refuses to run against anything that is not the local Supabase stack.
import { spawnSync } from "node:child_process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (!["localhost", "127.0.0.1"].includes(host) || url.includes("lsfyeemzwegsakcosmxa")) {
  console.error("[rehearsal] refusing: NEXT_PUBLIC_SUPABASE_URL is not the local stack.");
  process.exit(1);
}

function run(label, cmd, args) {
  console.log(`\n[rehearsal] ${label}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) {
    console.error(`[rehearsal] FAILED at: ${label}`);
    process.exit(r.status ?? 1);
  }
}

// 1. Drop and rebuild the local DB: applies supabase/migrations in order (baseline first, then new ones).
run("reset local DB (baseline + all migrations)", "npx", ["supabase", "db", "reset", "--local", "--yes"]);
// 2. Full e2e suite against the rebuilt DB.
run("full e2e suite", "npx", ["playwright", "test", "-c", "tests/e2e/playwright.config.ts"]);
console.log("\n[rehearsal] PASSED");
