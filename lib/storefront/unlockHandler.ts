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

export function sanitizeReturnTo(raw: string | undefined | null): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  if (/[\r\n\0]/.test(trimmed)) return "/";
  return trimmed;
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
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "0.0.0.0";
}

export async function handleUnlockRequest(
  request: Request,
  deps: UnlockDeps
): Promise<Response> {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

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
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }

  const store = await deps.findStoreBySubdomain(subdomain);
  if (!store || store.access_mode !== "password" || !store.storefront_password_hash) {
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }

  const ipHash = await hashIp(extractClientIp(request.headers));
  const now = Date.now();
  const oneMinuteAgo = new Date(now - 60 * 1000).toISOString();
  const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();

  // Check rate limit BEFORE Argon2 verification
  const [recentMinuteFailures, recentHourFailures] = await Promise.all([
    deps.countRecentFailures(store.id, ipHash, oneMinuteAgo),
    deps.countRecentFailures(store.id, ipHash, oneHourAgo),
  ]);

  if (recentMinuteFailures >= 5) {
    return Response.json(
      { error: "Too many attempts. Try again shortly." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }
  if (recentHourFailures >= 20) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: { "Retry-After": "3600" } }
    );
  }

  const verifyFn = deps.verifyPassword ?? verifyStorefrontPassword;
  const ok = await verifyFn(store.storefront_password_hash, password);

  await deps.recordAttempt({
    storeId: store.id,
    ipHash,
    success: ok,
  });

  if (!ok) {
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }

  const version = store.storefront_password_version ?? 0;
  const token = await signAccessToken({
    storeId: store.id,
    version,
    ttlSeconds: ACCESS_COOKIE_TTL_SECONDS,
  });

  const cookieHeader = accessCookieHeader(token, ACCESS_COOKIE_TTL_SECONDS);
  const accept = request.headers.get("accept") || "";
  if (accept.includes("application/json")) {
    return Response.json(
      { ok: true, token },
      { status: 200, headers: { "Set-Cookie": cookieHeader } }
    );
  }

  const safeReturnTo = sanitizeReturnTo(returnToRaw);
  const location = new URL(safeReturnTo, request.url).toString();
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      "Set-Cookie": cookieHeader,
    },
  });
}
