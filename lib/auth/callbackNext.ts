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
