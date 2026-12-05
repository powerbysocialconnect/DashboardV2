import {
  ACCESS_COOKIE_TTL_SECONDS,
  accessCookieHeader,
  hashIp,
  signAccessToken,
  verifyStorefrontPassword,
} from "./access";

export interface UnlockStoreRecord {
  id: string;
  subdomain: string;
  access_mode: string | null;
  storefront_password_hash: string | null;
  storefront_password_version: number | null;
  public_status?: string | null;
  billing_status?: string | null;
  is_disabled?: boolean | null;
}

export interface UnlockDeps {
  findStoreBySubdomain: (subdomain: string) => Promise<UnlockStoreRecord | null>;
  countRecentFailures: (
    storeId: string,
    ipHash: string,
    sinceIso: string
  ) => Promise<number>;
  recordAttempt: (input: {
    storeId: string;
    ipHash: string;
    success: boolean;
  }) => Promise<void>;
  verifyPassword?: (hash: string, pw: string) => Promise<boolean>;
}

export function sanitizeReturnTo(
  raw: string | undefined | null,
  requestUrl = "https://placeholder.local"
): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) {
    return "/";
  }
  try {
    const base = new URL(requestUrl);
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base.origin || resolved.pathname.startsWith("//")) {
      return "/";
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/";
  }
}

export function isSameOriginRequest(headers: Headers, requestUrl: string): boolean {
  const secFetchSite = headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const origin = headers.get("origin");
  if (!origin) {
    // Allow non-browser or same-origin form posts without Origin only when sec-fetch-site wasn't cross-site
    return true;
  }

  let expectedOrigin: string;
  const host = headers.get("x-forwarded-host") || headers.get("host");
  if (host) {
    const proto = headers.get("x-forwarded-proto") || new URL(requestUrl).protocol.replace(":", "");
    expectedOrigin = `${proto}://${host}`;
  } else {
    expectedOrigin = new URL(requestUrl).origin;
  }

  return origin.toLowerCase() === expectedOrigin.toLowerCase();
}

export function extractClientIp(headers: Headers): string {
  const vercelIp = headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const first = vercelIp.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return "0.0.0.0";
}

function wantsJsonResponse(headers: Headers): boolean {
  const accept = headers.get("accept") || "";
  const contentType = headers.get("content-type") || "";
  return accept.includes("application/json") || contentType.includes("application/json");
}

function redirectWithError(
  requestUrl: string,
  returnToRaw: string | undefined,
  errorCode: "incorrect" | "rate_limited",
  retryAfter?: string
): Response {
  const target = new URL(sanitizeReturnTo(returnToRaw, requestUrl), requestUrl);
  target.searchParams.set("error", errorCode);
  return new Response(null, {
    status: 303,
    headers: {
      Location: target.pathname + target.search + target.hash,
      "Cache-Control": "no-store",
      ...(retryAfter ? { "Retry-After": retryAfter } : {}),
    },
  });
}

export async function handleUnlockRequest(
  request: Request,
  deps: UnlockDeps
): Promise<Response> {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const prefersJson = wantsJsonResponse(request.headers);
  let subdomain = "";
  let password = "";
  let returnToRaw: string | undefined;

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = await request.json().catch(() => null);
    if (body && typeof body === "object") {
      subdomain = typeof body.subdomain === "string" ? body.subdomain.trim().toLowerCase() : "";
      password = typeof body.password === "string" ? body.password : "";
      returnToRaw = typeof body.returnTo === "string" ? body.returnTo : undefined;
    }
  } else {
    const formData = await request.formData().catch(() => null);
    if (formData) {
      const sub = formData.get("subdomain");
      const pw = formData.get("password");
      const rt = formData.get("returnTo");
      subdomain = typeof sub === "string" ? sub.trim().toLowerCase() : "";
      password = typeof pw === "string" ? pw : "";
      returnToRaw = typeof rt === "string" ? rt : undefined;
    }
  }

  if (!subdomain || !password) {
    return prefersJson
      ? Response.json({ error: "Incorrect password" }, { status: 401 })
      : redirectWithError(request.url, returnToRaw, "incorrect");
  }

  const store = await deps.findStoreBySubdomain(subdomain);
  if (!store || store.access_mode !== "password" || !store.storefront_password_hash) {
    return prefersJson
      ? Response.json({ error: "Incorrect password" }, { status: 401 })
      : redirectWithError(request.url, returnToRaw, "incorrect");
  }

  const ipHash = await hashIp(extractClientIp(request.headers));
  const now = Date.now();
  const oneMinuteAgo = new Date(now - 60 * 1000).toISOString();
  const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();

  // Check rate limit BEFORE Argon2 verification (fail closed on DB errors)
  let recentMinuteFailures: number;
  let recentHourFailures: number;
  try {
    [recentMinuteFailures, recentHourFailures] = await Promise.all([
      deps.countRecentFailures(store.id, ipHash, oneMinuteAgo),
      deps.countRecentFailures(store.id, ipHash, oneHourAgo),
    ]);
  } catch {
    return prefersJson
      ? Response.json({ error: "Service temporarily unavailable" }, { status: 503 })
      : redirectWithError(request.url, returnToRaw, "rate_limited", "60");
  }

  if (recentMinuteFailures >= 5) {
    return prefersJson
      ? Response.json(
          { error: "Too many attempts. Try again shortly." },
          { status: 429, headers: { "Retry-After": "60" } }
        )
      : redirectWithError(request.url, returnToRaw, "rate_limited", "60");
  }
  if (recentHourFailures >= 20) {
    return prefersJson
      ? Response.json(
          { error: "Too many attempts. Try again later." },
          { status: 429, headers: { "Retry-After": "3600" } }
        )
      : redirectWithError(request.url, returnToRaw, "rate_limited", "3600");
  }

  const verifyFn = deps.verifyPassword ?? verifyStorefrontPassword;
  const ok = await verifyFn(store.storefront_password_hash, password);

  try {
    await deps.recordAttempt({
      storeId: store.id,
      ipHash,
      success: ok,
    });
  } catch {
    return prefersJson
      ? Response.json({ error: "Service temporarily unavailable" }, { status: 503 })
      : redirectWithError(request.url, returnToRaw, "rate_limited", "60");
  }

  if (!ok) {
    return prefersJson
      ? Response.json({ error: "Incorrect password" }, { status: 401 })
      : redirectWithError(request.url, returnToRaw, "incorrect");
  }

  const version = store.storefront_password_version ?? 0;
  const token = await signAccessToken({
    storeId: store.id,
    version,
    ttlSeconds: ACCESS_COOKIE_TTL_SECONDS,
  });

  const cookieHeader = accessCookieHeader(token, ACCESS_COOKIE_TTL_SECONDS);
  if (prefersJson) {
    const accept = request.headers.get("accept") || "";
    return Response.json(
      accept.includes("application/json") ? { ok: true, token } : { ok: true },
      { status: 200, headers: { "Set-Cookie": cookieHeader, "Cache-Control": "no-store" } }
    );
  }

  const safeReturnTo = sanitizeReturnTo(returnToRaw, request.url);
  const successUrl = new URL(safeReturnTo, request.url);
  successUrl.searchParams.delete("error");
  return new Response(null, {
    status: 303,
    headers: {
      // Relative Location keeps the browser on the storefront host even when
      // Next.js uses its internal listening address in request.url.
      Location: successUrl.pathname + successUrl.search + successUrl.hash,
      "Cache-Control": "no-store",
      "Set-Cookie": cookieHeader,
    },
  });
}
