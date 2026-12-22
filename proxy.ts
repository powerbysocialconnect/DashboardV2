import { type NextRequest, NextResponse } from "next/server";
import {
  dropHostOnlyCopies,
  settleDoubledSession,
  updateSession,
  writeSessionCookies,
  type SessionCookie,
} from "@/lib/supabase/middleware";
import { findOfflineStoreForHost } from "@/lib/storefront/paused-store";
import { resolveStorefrontHostGate, type StorefrontHostGate } from "@/lib/storefront/resolveHostGate";
import {
  isLocalDevHost,
  isPlatformAdminPath,
  isPlatformControlPlaneHost,
  isPlatformDomainHost,
  loopbackRewriteHost,
  resolveHostRouting,
  shouldBypassCanonicalRedirect,
  stripStorePrefix,
  type ResolvedHostRecord,
} from "@/lib/stores/routing";
import { isStorePubliclyAccessible, type EffectiveStoreState } from "@/lib/stores/storeState";
import { ACCESS_COOKIE, verifyAccessToken } from "@/lib/storefront/access";
import { getStorefrontSessionRole } from "@/lib/storefront/storefrontSession";
import { createServerClient, DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";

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
  url.pathname = isRootPath ? `/store/${subdomain}` : `/storefront-holding/${subdomain}`;
  url.search = "";

  const requestHeaders = new Headers(request.headers);
  const returnTo = request.nextUrl.clone();
  const unlockError = returnTo.searchParams.get("error");
  returnTo.searchParams.delete("error");
  requestHeaders.set("x-store-pathname", returnTo.pathname + returnTo.search);
  requestHeaders.delete("x-store-unlock-error");
  if (unlockError === "incorrect" || unlockError === "rate_limited") {
    requestHeaders.set("x-store-unlock-error", unlockError);
  }

  const response = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  applyPasswordLockedHeaders(response.headers, isRootPath);
  response.headers.set("x-store-subdomain", subdomain);
  response.headers.set("x-store-public-status", "password_locked");
  response.headers.set("x-store-pathname", pathname);
  if (isCustomDomain) response.headers.set("x-custom-domain", cleanHost);
  return response;
}

export interface ProxyDeps {
  resolveGate: (cleanHost: string) => Promise<StorefrontHostGate | null>;
  verifyToken: (
    token: string | undefined,
    opts: { storeId: string; version: number }
  ) => Promise<boolean>;
  updateSessionFn: (request: NextRequest) => Promise<NextResponse>;
  findOfflineStoreFn: typeof findOfflineStoreForHost;
}

export async function runProxy(
  request: NextRequest,
  deps?: ProxyDeps,
  /** Receives the sign-in cookies when an old sign-in was renewed here. The browser must get them, or it is signed out later. */
  onRenewed: (cookies: SessionCookie[]) => void = () => {}
): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/webhooks/") ||
    pathname.startsWith("/auth/") ||
    pathname === "/api/storefront/unlock" ||
    pathname === "/api/storefront/lock" ||
    pathname === "/storefront-holding.css"
  ) {
    return NextResponse.next();
  }

  const hostname = request.headers.get("host") || "";
  const cleanHost = hostname.split(":")[0].toLowerCase();
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

  // Our own store rewrite coming back through a loopback server: render it, never redirect.
  const visitorHost = loopbackRewriteHost(hostname, request.headers.get("x-forwarded-host"), pathname);
  if (visitorHost) {
    const headers = new Headers(request.headers);
    headers.set("host", visitorHost);
    if (!headers.get("x-store-pathname") && pathname.startsWith("/store/")) {
      const slug = pathname.split("/")[2] || "";
      const stripped = stripStorePrefix(pathname, slug);
      if (stripped) {
        headers.set("x-store-pathname", stripped);
        headers.set("x-store-subdomain", slug);
      }
    }
    return NextResponse.next({ request: { headers } });
  }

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
            setAll(cookiesToSet: SessionCookie[]) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
              onRenewed(cookiesToSet);
            },
          },
        }
      );

  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
    return NextResponse.next();
  }
  const bypassStoreGate = shouldBypassCanonicalRedirect(pathname);

  let gate: StorefrontHostGate | null;
  try {
    gate = deps ? await deps.resolveGate(cleanHost) : await resolveStorefrontHostGate(supabase!, cleanHost);
  } catch {
    if (bypassStoreGate) return NextResponse.next();
    const response = new NextResponse("Storefront temporarily unavailable.", { status: 503 });
    applyPasswordLockedHeaders(response.headers, false);
    return response;
  }

  if (
    gate &&
    gate.effective_state !== "password_locked" &&
    !isStorePubliclyAccessible(gate.effective_state) &&
    !bypassStoreGate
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
      search: request.nextUrl.search,
      rootDomain,
      resolvedHost: {
        store_id: gate.store_id,
        subdomain: gate.subdomain,
        public_status: gate.effective_state,
        primary_domain: gate.primary_domain,
        custom_storefront_url: gate.custom_storefront_url,
        hosted_site_paused_at: gate.hosted_site_paused_at,
        effective_state: gate.effective_state,
      },
    });
    if (
      canonicalDecision.action === "redirect_platform" ||
      canonicalDecision.action === "redirect_primary"
    ) {
      const redirectUrl = new URL(request.url);
      redirectUrl.host = canonicalDecision.targetHost;
      if (canonicalDecision.action === "redirect_primary" && canonicalDecision.pathname) {
        redirectUrl.pathname = canonicalDecision.pathname;
      }
      const response = NextResponse.redirect(redirectUrl, canonicalDecision.status);
      applyPasswordLockedHeaders(response.headers, true);
      return response;
    }

    if (canonicalDecision.action === "redirect_short_path") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = canonicalDecision.pathname;
      const response = NextResponse.redirect(redirectUrl, canonicalDecision.status);
      applyPasswordLockedHeaders(response.headers, true);
      return response;
    }

    if (!bypassStoreGate) {
      const version = gate.storefront_password_version;
      const token = request.cookies.get(ACCESS_COOKIE)?.value;
      const verifyToken = deps?.verifyToken ?? verifyAccessToken;
      passwordUnlocked = typeof version === "number" &&
        await verifyToken(token, { storeId: gate.store_id, version });

      // Deep links need an explicit HTTP status. Check only requests carrying a
      // Supabase session here so an owner preview can reach the original page.
      if (!passwordUnlocked && pathname !== "/" && supabase &&
        request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name))) {
        passwordUnlocked = Boolean(await getStorefrontSessionRole(supabase, { id: gate.store_id }));
      }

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
          custom_storefront_url: gate.custom_storefront_url,
          hosted_site_paused_at: gate.hosted_site_paused_at,
          effective_state: gate.effective_state,
        }
      : null;

  const decision = resolveHostRouting({
    host: cleanHost,
    pathname,
    search: request.nextUrl.search,
    rootDomain,
    resolvedHost,
  });

  if (decision.action === "redirect_platform" || decision.action === "redirect_primary") {
    const redirectUrl = new URL(request.url);
    redirectUrl.host = decision.targetHost;
    if (decision.action === "redirect_primary" && decision.pathname) {
      redirectUrl.pathname = decision.pathname;
    }
    return NextResponse.redirect(redirectUrl, decision.status);
  }

  if (decision.action === "redirect_short_path") {
    const redirectUrl = new URL(request.url);
    redirectUrl.pathname = decision.pathname;
    const response = NextResponse.redirect(redirectUrl, decision.status);
    if (gate?.effective_state === "password_locked") {
      applyPasswordLockedHeaders(response.headers, true);
    }
    return response;
  }

  if (decision.action === "redirect_external") {
    const response = NextResponse.redirect(decision.targetUrl, decision.status);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  if (decision.action === "rewrite_store") {
    const url = request.nextUrl.clone();
    url.pathname = `/store/${decision.subdomain}${pathname === "/" ? "" : pathname}`;

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-store-subdomain", decision.subdomain);
    requestHeaders.set("x-store-pathname", pathname);
    if (decision.isCustomDomain) {
      requestHeaders.set("x-custom-domain", cleanHost);
    }

    const response = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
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

  if (passwordUnlocked && gate && (pathname === `/store/${gate.subdomain}` || pathname.startsWith(`/store/${gate.subdomain}/`))) {
    const response = NextResponse.next();
    applyPasswordLockedHeaders(response.headers, true);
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

  if (!gate && cleanHost) {
    return new NextResponse("Store not found.", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  return deps ? await deps.updateSessionFn(request) : await updateSession(request);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Pages only: an API or auth route may be writing a new sign-in itself.
  const page = request.method === "GET" && !pathname.startsWith("/api/") && !pathname.startsWith("/auth/");
  const { names: doubled, settled } = page ? settleDoubledSession(request) : { names: [], settled: false };
  let renewed: SessionCookie[] = [];
  const response = await runProxy(request, undefined, (cookies) => {
    renewed = cookies;
  });
  if (renewed.length) {
    // A later step may have written newer ones already.
    writeSessionCookies(request, response, renewed.filter(({ name }) => !response.cookies.get(name)));
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (doubled.length) {
    // Keep the one the server used, as the shared cookie, and clear what is left of the other.
    const kept = settled
      ? doubled
          .filter((name) => !response.cookies.get(name))
          .map((name) => {
            const value = request.cookies.get(name)?.value;
            return { name, value: value ?? "", options: value ? DEFAULT_COOKIE_OPTIONS : { path: "/", maxAge: 0 } };
          })
      : [];
    writeSessionCookies(request, response, kept);
    dropHostOnlyCopies(request, response, doubled);
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: [
    // Static files in /public (images and theme fonts) skip the proxy, so they
    // also load on store subdomains instead of being rewritten to a store page.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|otf)$).*)",
  ],
};
