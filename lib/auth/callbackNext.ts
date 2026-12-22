import { parseStallPlanParam, type StallPlanTier } from "@/lib/stalls/plans";

const TEST_SUPABASE_HOST = "cxxejzrxeqydygwxpalz.supabase.co";

/**
 * Validates an internal post-auth redirect target (e.g. `/dashboard`, `/admin`).
 * Rejects protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`),
 * absolute URLs, and control characters to prevent open redirects.
 */
export function sanitizeCallbackNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return null;
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function isAuthLoopPath(pathWithQuery: string): boolean {
  const pathname = pathWithQuery.split("?")[0] || "";
  return /^\/(login|signup|auth)(\/|$)/i.test(pathname);
}

/**
 * Builds the query string for redirecting a signed-out user to `/login`.
 * Keeps the requested path + query in `?next=...` unless it is bare `/dashboard`
 * or rejected by open-redirect protection.
 */
export function buildLoginRedirectSearch(pathname: string, search: string): string {
  const safe = sanitizeCallbackNextPath(`${pathname}${search}`);
  if (!safe || isAuthLoopPath(safe) || safe === "/dashboard") return "";
  return `?next=${encodeURIComponent(safe)}`;
}

/**
 * Resolves where `/login` should send a signed-in user.
 * Returns null for admins with no explicit `next` so the Merchant/Admin picker stays intact.
 */
export function resolvePostLoginPath(
  rawNext: string | null | undefined,
  options: { isAdmin: boolean }
): string | null {
  const safe = sanitizeCallbackNextPath(rawNext);
  if (safe && !isAuthLoopPath(safe)) return safe;
  return options.isAdmin ? null : "/dashboard";
}

/** Builds the `/auth/callback` URL for OAuth, preserving a safe `next` path if present. */
export function buildOAuthCallbackUrl(
  origin: string,
  rawNext: string | null | undefined
): string {
  const safe = sanitizeCallbackNextPath(rawNext);
  if (safe && !isAuthLoopPath(safe)) {
    return `${origin}/auth/callback?next=${encodeURIComponent(safe)}`;
  }
  return `${origin}/auth/callback`;
}

/** Detects whether a `next` destination is the stall setup page and returns the sanitized plan tier. */
export function describeStallSetupNext(
  rawNext: string | null | undefined
): { isStallSetup: boolean; plan: StallPlanTier | null } {
  const safe = sanitizeCallbackNextPath(rawNext);
  if (!safe) return { isStallSetup: false, plan: null };
  try {
    const parsed = new URL(safe, "http://localhost");
    if (parsed.pathname !== "/dashboard/stall/setup") {
      return { isStallSetup: false, plan: null };
    }
    const plan = parseStallPlanParam(parsed.searchParams.get("plan")) ?? "basic";
    return { isStallSetup: true, plan };
  } catch {
    return { isStallSetup: false, plan: null };
  }
}

/**
 * Restricts non-PKCE `token_hash` verification to `type=magiclink` on the
 * dedicated TEST Supabase project only, preventing login CSRF on production.
 */
export function canAcceptMagicLinkTokenHash(
  supabaseUrl: string | null | undefined,
  otpType: string | null | undefined
): boolean {
  if (otpType !== "magiclink") return false;
  const trimmed = (supabaseUrl || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === TEST_SUPABASE_HOST
    );
  } catch {
    return false;
  }
}

const withNext = (path: string, rawNext: string | null | undefined) => {
  const safe = sanitizeCallbackNextPath(rawNext);
  return safe && !isAuthLoopPath(safe) ? `${path}?next=${encodeURIComponent(safe)}` : path;
};

/** `/login`, keeping a safe `next`. */
export const buildLoginPath = (rawNext: string | null | undefined) => withNext("/login", rawNext);

/** The page that sets a new password, keeping a safe `next` for afterwards. */
export const buildNewPasswordPath = (rawNext: string | null | undefined) => withNext("/login/new-password", rawNext);
