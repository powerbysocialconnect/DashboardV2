import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { findOfflineStoreForHost } from "@/lib/storefront/paused-store";
import { resolveStoreGateCached } from "@/lib/stores/hostname";
import {
  isLocalDevHost,
  isPlatformAdminPath,
  isPlatformDomainHost,
  resolveHostRouting,
  shouldBypassCanonicalRedirect,
  type ResolvedHostRecord,
} from "@/lib/stores/routing";
import { isStorePubliclyAccessible, type EffectiveStoreState } from "@/lib/stores/storeState";
import { ACCESS_COOKIE, verifyAccessToken } from "@/lib/storefront/access";
import { createServerClient } from "@supabase/ssr";

const PLATFORM_RESERVED_SUBDOMAINS = new Set([
  "www",
  "admin",
  "dashboard",
  "api",
  "app",
]);

function isPlatformControlPlaneHost(host: string, rootDomain: string): boolean {
  const clean = host.split(":")[0].toLowerCase();
  if (clean === rootDomain.toLowerCase() || clean === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return true;
  }
  if (isPlatformDomainHost(clean, rootDomain)) {
    const label = clean.split(".")[0];
    return PLATFORM_RESERVED_SUBDOMAINS.has(label);
  }
  if (clean.endsWith("vercel.app") && clean.split(".").length <= 3) {
    return true;
  }
  return false;
}

function rewriteToGate(
  request: NextRequest,
  subdomain: string,
  state: EffectiveStoreState,
  publicNoticeCopy?: string | null
) {
  const url = request.nextUrl.clone();
  url.pathname = `/store-gate/${subdomain}`;
  url.search = "";
  url.searchParams.set("state", state);
  if (state === "paused_full" && publicNoticeCopy) {
    url.searchParams.set("notice", publicNoticeCopy);
  }

  const response = NextResponse.rewrite(url);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

function applyPasswordLockedHeaders(
  headers: Headers,
  isRootPath: boolean
): void {
  headers.set("Cache-Control", "no-store, private");
  headers.set("Vary", "Cookie");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  if (!isRootPath) {
    headers.set("Retry-After", "3600");
  }
}

function rewriteToPasswordGate(
  request: NextRequest,
  subdomain: string,
  cleanHost: string,
  isCustomDomain: boolean
) {
  const { pathname } = request.nextUrl;
  const isRootPath = pathname === "/";
  const url = request.nextUrl.clone();
  url.pathname = `/store/${subdomain}${isRootPath ? "" : pathname}`;

  const response = NextResponse.rewrite(url, {
    status: isRootPath ? 200 : 503,
  });
  applyPasswordLockedHeaders(response.headers, isRootPath);
  response.headers.set("x-store-subdomain", subdomain);
  response.headers.set("x-store-public-status", "password_locked");
  response.headers.set("x-store-pathname", pathname);
  const unlockError = request.nextUrl.searchParams.get("error");
  if (unlockError === "incorrect" || unlockError === "rate_limited") {
    response.headers.set("x-store-unlock-error", unlockError);
  }
  if (isCustomDomain) {
    response.headers.set("x-custom-domain", cleanHost);
  }
  return response;
}

export interface ProxyDeps {
  resolveGate: (cleanHost: string) => Promise<{
    store_id: string;
    subdomain: string;
    effective_state: EffectiveStoreState;
    public_notice_copy: string | null;
    primary_domain: string | null;
    storefront_password_version?: number | null;
  } | null>;
  loadPasswordVersion: (storeId: string) => Promise<number>;
  verifyToken: (
    token: string | undefined,
    opts: { storeId: string; version: number }
  ) => Promise<boolean>;
  updateSessionFn: (request: NextRequest) => Promise<NextResponse>;
  findOfflineStoreFn: typeof findOfflineStoreForHost;
}

export async function runProxy(
  request: NextRequest,
  deps?: ProxyDeps
): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/webhooks/") ||
    pathname.startsWith("/auth/") ||
    pathname === "/api/storefront/unlock" ||
    pathname === "/api/storefront/lock"
  ) {
    return NextResponse.next();
  }

  const hostname = request.headers.get("host") || "";
  const cleanHost = hostname.split(":")[0].toLowerCase();
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

  // Platform control-plane hosts (root, www, dashboard, admin, api, localhost, preview vercel.app)
  if (isPlatformControlPlaneHost(cleanHost, rootDomain)) {
    if (pathname.startsWith("/store/")) {
      const parts = pathname.split("/");
      const storeSlug = parts[2];
      if (storeSlug) {
        const restOfPath = parts.slice(3).join("/");
        const isLocal = cleanHost === "localhost" || isLocalDevHost(cleanHost);
        const port = hostname.split(":")[1];
        const targetHost = isLocal
          ? `${storeSlug}.localhost${port ? `:${port}` : ""}`
          : `${storeSlug}.${rootDomain}`;

        const redirectUrl = new URL(request.url);
        redirectUrl.host = targetHost;
        redirectUrl.pathname = restOfPath ? `/${restOfPath}` : "/";
        return NextResponse.redirect(redirectUrl);
      }
    }

    return await updateSession(request);
  }

  // Never serve /dashboard or /admin on a custom domain
  if (!isPlatformDomainHost(cleanHost, rootDomain) && !isLocalDevHost(cleanHost) && isPlatformAdminPath(pathname)) {
    const redirectUrl = new URL(request.url);
    redirectUrl.host = `dashboard.${rootDomain}`;
    return NextResponse.redirect(redirectUrl, 308);
  }

  const supabase = deps
    ? null
    : createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            },
          },
        }
      );

  const gate = deps
    ? await deps.resolveGate(cleanHost)
    : await resolveStoreGateCached(supabase!, cleanHost);

  const isMetadataOrBypass =
    shouldBypassCanonicalRedirect(pathname) ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml";

  if (
    gate &&
    gate.effective_state !== "password_locked" &&
    !isStorePubliclyAccessible(gate.effective_state) &&
    !isMetadataOrBypass
  ) {
    return rewriteToGate(
      request,
      gate.subdomain,
      gate.effective_state,
      gate.public_notice_copy
    );
  }

  let passwordUnlocked = false;
  if (gate && gate.effective_state === "password_locked") {
    // Canonical domain redirect happens before password unlock (each host unlocks separately).
    const canonicalDecision = resolveHostRouting({
      host: cleanHost,
      pathname,
      rootDomain,
      resolvedHost: {
        store_id: gate.store_id,
        subdomain: gate.subdomain,
        public_status: gate.effective_state,
        primary_domain: gate.primary_domain,
      },
    });
    if (
      canonicalDecision.action === "redirect_platform" ||
      canonicalDecision.action === "redirect_primary"
    ) {
      const redirectUrl = new URL(request.url);
      redirectUrl.host = canonicalDecision.targetHost;
      return NextResponse.redirect(redirectUrl, canonicalDecision.status);
    }

    if (!isMetadataOrBypass) {
      let version =
        typeof (gate as { storefront_password_version?: unknown }).storefront_password_version ===
        "number"
          ? (gate as { storefront_password_version: number }).storefront_password_version
          : undefined;
      if (version === undefined) {
        if (deps) {
          version = await deps.loadPasswordVersion(gate.store_id);
        } else {
          const { data: versionRow } = await supabase!
            .from("stores")
            .select("access_mode, storefront_password_version")
            .eq("id", gate.store_id)
            .maybeSingle();
          version =
            typeof (versionRow as { storefront_password_version?: unknown } | null)
              ?.storefront_password_version === "number"
              ? (versionRow as { storefront_password_version: number }).storefront_password_version
              : 0;
        }
      }

      const token = request.cookies.get(ACCESS_COOKIE)?.value;
      passwordUnlocked = deps
        ? await deps.verifyToken(token, { storeId: gate.store_id, version })
        : await verifyAccessToken(token, { storeId: gate.store_id, version });

      if (!passwordUnlocked) {
        const isCustomDomain =
          !isPlatformDomainHost(cleanHost, rootDomain) && !isLocalDevHost(cleanHost);
        return rewriteToPasswordGate(request, gate.subdomain, cleanHost, isCustomDomain);
      }
    }
  }

  const resolvedHost: ResolvedHostRecord | null =
    gate && (isStorePubliclyAccessible(gate.effective_state) || passwordUnlocked)
      ? {
          store_id: gate.store_id,
          subdomain: gate.subdomain,
          public_status: gate.effective_state,
          primary_domain: gate.primary_domain,
        }
      : null;

  const decision = resolveHostRouting({
    host: cleanHost,
    pathname,
    rootDomain,
    resolvedHost,
  });

  if (decision.action === "redirect_platform" || decision.action === "redirect_primary") {
    const redirectUrl = new URL(request.url);
    redirectUrl.host = decision.targetHost;
    return NextResponse.redirect(redirectUrl, decision.status);
  }

  if (decision.action === "rewrite_store") {
    const url = request.nextUrl.clone();
    url.pathname = `/store/${decision.subdomain}${pathname === "/" ? "" : pathname}`;

    const response = NextResponse.rewrite(url);
    response.headers.set("x-store-subdomain", decision.subdomain);
    response.headers.set("x-store-public-status", decision.publicStatus);
    response.headers.set("x-store-pathname", pathname);
    if (decision.publicStatus === "password_locked") {
      applyPasswordLockedHeaders(response.headers, true);
    }
    if (decision.isCustomDomain) {
      response.headers.set("x-custom-domain", cleanHost);
    }
    return response;
  }

  if (shouldBypassCanonicalRedirect(pathname) || pathname.startsWith("/store/")) {
    return deps ? await deps.updateSessionFn(request) : await updateSession(request);
  }

  // Fallback for pre-B1 databases where resolve_store_gate does not exist yet
  const offlineStore = deps
    ? await deps.findOfflineStoreFn(cleanHost, rootDomain)
    : await findOfflineStoreForHost(cleanHost, rootDomain);
  if (offlineStore?.public_status === "trashed") {
    return rewriteToGate(request, offlineStore.subdomain, "trashed");
  }
  if (offlineStore?.public_status === "paused_full") {
    return rewriteToGate(
      request,
      offlineStore.subdomain,
      "paused_full",
      null
    );
  }

  return deps ? await deps.updateSessionFn(request) : await updateSession(request);
}

export async function proxy(request: NextRequest) {
  return runProxy(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
