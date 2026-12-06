// Local-only guard for the e2e suite. The suite must never touch the live project.
// Values come from env (set by `npm run dev:stack` / .env.e2e), never hard-coded.

const LIVE_PROJECT_REF = "lsfyeemzwegsakcosmxa";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[e2e] missing env ${name}. See tests/e2e/README.md.`);
  }
  return value;
}

export function assertLocalStack(): void {
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1"].includes(host)) {
    throw new Error(`[e2e] refusing to run: Supabase URL host is "${host}", expected a local stack.`);
  }
  if (url.includes(LIVE_PROJECT_REF)) {
    throw new Error("[e2e] refusing to run: URL contains the live project ref.");
  }
}

export const DASHBOARD_URL = process.env.E2E_DASHBOARD_URL || "http://localhost:3000";
export const STOREFRONT_URL = process.env.E2E_STOREFRONT_URL || "http://localhost:3001";
