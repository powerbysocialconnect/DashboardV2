import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { findOfflineStoreForHost } from "@/lib/storefront/paused-store";
import { resolveStoreHostCached } from "@/lib/stores/hostname";
import {
  isLocalDevHost,
  isPlatformAdminPath,
  isPlatformDomainHost,
  resolveHostRouting,
  shouldBypassCanonicalRedirect,
} from "@/lib/stores/routing";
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

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/webhooks/") || pathname.startsWith("/auth/")) {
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

  const supabase = createServerClient(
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

  const resolvedHost = await resolveStoreHostCached(supabase, cleanHost);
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
    if (decision.isCustomDomain) {
      response.headers.set("x-custom-domain", cleanHost);
    }
    return response;
  }

  if (shouldBypassCanonicalRedirect(pathname) || pathname.startsWith("/store/")) {
    return await updateSession(request);
  }

  // Full pauses / trashed stores are hidden from public resolve_store_host
  const offlineStore = await findOfflineStoreForHost(cleanHost, rootDomain);
  if (offlineStore?.public_status === "trashed") {
    return new NextResponse("Store not found", { status: 404 });
  }
  if (offlineStore?.public_status === "paused_full") {
    const url = request.nextUrl.clone();
    url.pathname = `/store/${offlineStore.subdomain}${pathname === "/" ? "" : pathname}`;
    return NextResponse.rewrite(url);
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
