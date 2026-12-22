/** Pure checks for buyer accounts: the stall-domain cookie, hand-off return addresses and request origin. */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isLocalDevHost, isPlatformDomainHost } from "@/lib/stores/routing";

/** Cookie a stall on its own domain holds instead of a sign-in: one buyer, one stall. */
export const BUYER_COOKIE = "pc-stall-buyer";
/** The longest a browser keeps a cookie. It is useless without the live sign-in behind it, which is checked on every use. */
export const BUYER_COOKIE_SECONDS = 400 * 86_400;
export const HANDOFF_COOKIE = "pc-stall-handoff";
export const HANDOFF_SECONDS = 60;

function sign(value: string) {
  const secret = process.env.STALL_CHAT_SECRET;
  if (!secret || secret.length < 16) throw new Error("STALL_CHAT_SECRET is not configured");
  return createHmac("sha256", secret).update(`stall-buyer:${value}`).digest("base64url");
}

export function buyerCookieValue(userId: string, storeId: string, sessionId: string, now = Date.now()) {
  const payload = `${userId}.${storeId}.${sessionId}.${Math.floor(now / 1000) + BUYER_COOKIE_SECONDS}`;
  return `${payload}.${sign(payload)}`;
}

export const buyerCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: BUYER_COOKIE_SECONDS,
});

/** At most once a day, so most requests set nothing. */
export const cookieNeedsRenewal = (value: string, now = Date.now()) =>
  Number(value.split(".")[3]) - now / 1000 < BUYER_COOKIE_SECONDS - 86_400;

/** What a cookie we signed says, or null. The caller still checks that the sign-in behind it is alive. */
export function verifyBuyerCookie(value: unknown, now = Date.now()) {
  if (typeof value !== "string") return null;
  const [userId, storeId, sessionId, expires, signature, extra] = value.split(".");
  if (!signature || extra !== undefined || !(Number(expires) * 1000 > now)) return null;
  const expected = Buffer.from(sign(`${userId}.${storeId}.${sessionId}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { userId, storeId, sessionId };
}

/** The buyer a cookie names, only for the stall it was made for. */
export function readBuyerCookie(value: unknown, storeId: string, now = Date.now()) {
  const cookie = verifyBuyerCookie(value, now);
  return cookie?.storeId === storeId ? cookie : null;
}

/** The session id and sign-in methods inside an access token that Supabase has already accepted. */
export function sessionClaims(accessToken: string) {
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
  const amr = Array.isArray(claims.amr) ? (claims.amr as Array<{ method?: string; timestamp?: number }>) : [];
  return {
    sessionId: String(claims.session_id ?? ""),
    methods: amr.map((a) => a.method),
    /** When a code from an email was entered, in seconds. 0 if never in this sign-in. */
    codeAt: Math.max(0, ...amr.filter((a) => a.method === "otp").map((a) => Number(a.timestamp) || 0)),
  };
}

/** An emailed code or Google. A password alone does not show who owns an address: see provePassword. */
export const provesEmail = (methods: Array<string | undefined>) => methods.includes("otp") || methods.includes("oauth");

export const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export const rootDomain = () => process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

/** A stall's own domain: it cannot read the pixeocommerce.com sign-in cookie. */
export const isStallOwnHost = (host: string) =>
  !isPlatformDomainHost(host, rootDomain()) && !isLocalDevHost(host) && !host.split(":")[0].endsWith(".vercel.app");

export const requestHost = (request: Request) =>
  (request.headers.get("host") || new URL(request.url).host).toLowerCase();

/** Cookie-signed writes must come from a page on the same host. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host.toLowerCase() === requestHost(request);
  } catch {
    return false;
  }
}

/**
 * Where a hand-off may return to: one of the stall's verified domains, over https (http only outside production).
 * Null for anything else.
 */
export function handoffTarget(returnUrl: unknown, verifiedDomains: string[]): { origin: string; host: string; path: string } | null {
  if (typeof returnUrl !== "string" || returnUrl.length > 1000 || returnUrl.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(returnUrl);
  } catch {
    return null;
  }
  const httpAllowed = url.protocol === "http:" && process.env.NODE_ENV !== "production";
  if (url.protocol !== "https:" && !httpAllowed) return null;
  if (url.username || url.password || !verifiedDomains.includes(url.hostname.toLowerCase())) return null;
  return { origin: url.origin, host: url.host.toLowerCase(), path: `${url.pathname}${url.search}` };
}
