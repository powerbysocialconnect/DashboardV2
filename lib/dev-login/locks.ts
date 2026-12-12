/**
 * Hard locks for the local-only dev sign-in (/dev-login).
 *
 * Every lock must pass. If any one fails, the dev sign-in is disabled: the
 * /dev-login route returns 404 and /login behaves normally. The checks are
 * pure so they can be unit-tested without a server.
 */

export const DEV_LOGIN_TEST_HOST = "cxxejzrxeqydygwxpalz.supabase.co";
export const DEV_LOGIN_SWITCH_ENV = "DEV_LOCAL_LOGIN";

export interface DevLoginLockInput {
  /** process.env.NODE_ENV */
  nodeEnv: string | undefined;
  /** process.env.NEXT_PUBLIC_SUPABASE_URL */
  supabaseUrl: string | undefined;
  /** The full process environment, used to look for any VERCEL* variable. */
  env: Record<string, string | undefined>;
  /** process.env.DEV_LOCAL_LOGIN (explicit local switch in .env.preview.local). */
  switchValue: string | undefined;
  /** The Host header of the request. */
  host: string | null;
  /** Proxy headers that mean the request came through another machine or tunnel. */
  proxyHeaders: Array<string | null>;
}

export interface DevLoginLockResult {
  ok: boolean;
  failed: string[];
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function hostnameOf(rawHost: string): string {
  // Strip a port. Handles "[::1]:3000" and "name:3000".
  if (rawHost.startsWith("[")) {
    const end = rawHost.indexOf("]");
    return end === -1 ? rawHost : rawHost.slice(0, end + 1).toLowerCase();
  }
  return rawHost.split(":")[0].toLowerCase();
}

export function isLocalHostHeader(rawHost: string | null): boolean {
  if (!rawHost) return false;
  const name = hostnameOf(rawHost.trim());
  return LOCAL_HOSTNAMES.has(name) || name.endsWith(".localhost");
}

/**
 * True when one forwarded address or host names this computer. A proxy header
 * that names only loopback (for example x-forwarded-for: 127.0.0.1, which the
 * dev server adds to its own requests) does not mean the request came from
 * elsewhere. A header naming any other address or host does.
 */
export function isLocalForwardedEntry(rawEntry: string): boolean {
  let value = rawEntry.trim().replace(/^"|"$/g, "");
  if (value === "") return true;
  if (value === "::1" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value)) return true;
  return isLocalHostHeader(value);
}

/** Checks every entry of a proxy header value, including Forwarded "for=" and "host=" pairs. */
export function proxyHeaderNamesRemote(value: string | null): boolean {
  if (value === null || value.trim() === "") return false;
  for (const item of value.split(",")) {
    for (const part of item.split(";")) {
      const eq = part.indexOf("=");
      if (eq !== -1) {
        // Forwarded header pairs: only "for" and "host" name a machine.
        const key = part.slice(0, eq).trim().toLowerCase();
        if (key !== "for" && key !== "host") continue;
      }
      const entry = eq === -1 ? part : part.slice(eq + 1);
      if (!isLocalForwardedEntry(entry)) return true;
    }
  }
  return false;
}

export function checkDevLoginLocks(input: DevLoginLockInput): DevLoginLockResult {
  const failed: string[] = [];

  if (input.nodeEnv !== "development") {
    failed.push("NODE_ENV is not development");
  }

  let supabaseHostOk = false;
  try {
    const parsed = new URL((input.supabaseUrl || "").trim());
    supabaseHostOk =
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === DEV_LOGIN_TEST_HOST;
  } catch {
    supabaseHostOk = false;
  }
  if (!supabaseHostOk) {
    failed.push(`Supabase URL is not the TEST project ${DEV_LOGIN_TEST_HOST}`);
  }

  const vercelKeys = Object.keys(input.env).filter(
    (key) => key.toUpperCase().startsWith("VERCEL") && (input.env[key] ?? "") !== ""
  );
  if (vercelKeys.length > 0) {
    failed.push("a VERCEL variable is set (hosted environment)");
  }

  if (!isLocalHostHeader(input.host)) {
    failed.push("request host is not this computer (localhost, 127.0.0.1 or *.localhost)");
  }

  if (input.proxyHeaders.some((value) => proxyHeaderNamesRemote(value))) {
    failed.push("request came through a proxy or tunnel");
  }

  if (input.switchValue !== "1") {
    failed.push(`${DEV_LOGIN_SWITCH_ENV} is not set to 1 in .env.preview.local`);
  }

  return { ok: failed.length === 0, failed };
}

/** Reads the locks from the live process and the request headers. */
export function devLoginLocksFromRequest(headers: Headers): DevLoginLockResult {
  return checkDevLoginLocks({
    nodeEnv: process.env.NODE_ENV,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    env: process.env,
    switchValue: process.env[DEV_LOGIN_SWITCH_ENV],
    host: headers.get("host"),
    proxyHeaders: [
      headers.get("x-forwarded-for"),
      headers.get("x-forwarded-host"),
      headers.get("x-real-ip"),
      headers.get("forwarded"),
    ],
  });
}

export function isDevLoginEnabled(headers: Headers): boolean {
  return devLoginLocksFromRequest(headers).ok;
}
