export interface ResolvedHostRecord {
  store_id: string;
  subdomain: string;
  public_status: string;
  primary_domain: string | null;
  custom_storefront_url?: string | null;
  hosted_site_paused_at?: string | null;
  effective_state?: string | null;
}

export type HostRoutingDecision =
  | { action: "redirect_platform"; targetHost: string; status: 308 }
  | { action: "redirect_primary"; targetHost: string; pathname?: string; status: 308 }
  | { action: "redirect_short_path"; pathname: string; status: 308 }
  | { action: "redirect_external"; targetUrl: string; status: 307 }
  | {
      action: "rewrite_store";
      subdomain: string;
      publicStatus: string;
      isCustomDomain: boolean;
    }
  | { action: "next" };

/**
 * If `pathname` starts with `/store/<subdomain>` (case-insensitive on the slug),
 * returns the clean short path ("/" or "/..."). Otherwise returns null.
 */
export function stripStorePrefix(pathname: string, subdomain: string): string | null {
  const sub = subdomain.trim().toLowerCase();
  if (!sub) return null;
  const prefix = `/store/${sub}`;
  const lower = pathname.toLowerCase();
  if (lower === prefix) return "/";
  if (lower.startsWith(`${prefix}/`)) {
    return pathname.slice(prefix.length) || "/";
  }
  return null;
}

export const PLATFORM_RESERVED_SUBDOMAINS = new Set([
  "www",
  "admin",
  "dashboard",
  "api",
  "app",
  // Public demo stall host (serves app/stalls, not a store lookup).
  "demos",
]);

/**
 * True for platform control-plane hosts (root domain, www, dashboard, admin, api, demos,
 * localhost, 127.0.0.1, IPv4, and preview *.vercel.app). False for stall subdomains and
 * custom domains.
 */
export function isPlatformControlPlaneHost(host: string, rootDomain?: string): boolean {
  const clean = (host || "").split(":")[0].toLowerCase();
  const root = (rootDomain ?? DEFAULT_ROOT_DOMAIN).toLowerCase();
  if (!clean || clean === root || clean === "localhost" || clean === "127.0.0.1" || /^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return true;
  }
  if (isPlatformDomainHost(clean, root)) {
    const label = clean.split(".")[0];
    return PLATFORM_RESERVED_SUBDOMAINS.has(label);
  }
  if (clean.endsWith(".vercel.app") && clean.split(".").length <= 3) {
    return true;
  }
  return false;
}

/**
 * Origin where /buying/* buyer account pages live.
 * On Vercel, www.<root> and <root> serve the marketing site (no /buying); buyer pages live
 * on dashboard.<root>. Locally and on preview *.vercel.app deployments, stay on the local
 * or preview host so tests work without pointing at production.
 */
export function getBuyerPagesOrigin(
  currentHost?: string | null,
  options?: { rootDomain?: string; appUrl?: string; protocol?: string }
): string {
  const rawHost = String(currentHost ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  const cleanHost = rawHost.split(":")[0].toLowerCase();
  const port = rawHost.split(":")[1];
  const root = (options?.rootDomain ?? DEFAULT_ROOT_DOMAIN).replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();

  if (cleanHost && isLocalDevHost(cleanHost)) {
    const proto = options?.protocol ? `${options.protocol.replace(/:$/, "")}:` : "http:";
    return `${proto}//localhost${port ? `:${port}` : ""}`;
  }

  if (cleanHost && cleanHost.endsWith(".vercel.app") && cleanHost.split(".").length <= 3) {
    return `https://${cleanHost}`;
  }

  const configured = (options?.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  return `https://dashboard.${root}`;
}

export function buildBuyerPagesUrl(
  path: string,
  currentHost?: string | null,
  options?: { rootDomain?: string; appUrl?: string; protocol?: string }
): string {
  const origin = getBuyerPagesOrigin(currentHost, options);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${normalizedPath}`;
}

/**
 * Hydration-safe link target for buyer pages (e.g. "/buying") rendered on components
 * shared between the control-plane host and stall hosts (such as the BuyerTop logo).
 * Returns external=true when `currentHost` is unknown (SSR / first paint) or on another
 * origin, so callers render a plain `<a>` to the buyer origin instead of a relative `<Link>`
 * that 404s on a stall host. Once mounted on the buyer origin itself, returns the relative
 * path with external=false so Next.js client navigation keeps working.
 */
export function resolveBuyerPagesLink(
  path: string,
  currentHost?: string | null,
  options?: { rootDomain?: string; appUrl?: string; protocol?: string }
): { href: string; external: boolean } {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = buildBuyerPagesUrl(normalizedPath, currentHost, options);
  const cleanCurrent = String(currentHost ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
  if (!cleanCurrent) {
    return { href: fullUrl, external: true };
  }
  try {
    const targetHost = new URL(fullUrl).host.toLowerCase();
    if (targetHost === cleanCurrent) {
      return { href: normalizedPath, external: false };
    }
  } catch {
    // Fall through to full URL.
  }
  return { href: fullUrl, external: true };
}

export function isPlatformDomainHost(host: string, rootDomain: string): boolean {
  const cleanHost = host.split(":")[0].toLowerCase();
  const cleanRoot = rootDomain.toLowerCase();
  return cleanHost === cleanRoot || cleanHost.endsWith(`.${cleanRoot}`);
}

export function isLocalDevHost(host: string): boolean {
  const cleanHost = host.split(":")[0].toLowerCase();
  return (
    cleanHost === "localhost" ||
    cleanHost.endsWith(".localhost") ||
    cleanHost.endsWith(".local") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(cleanHost)
  );
}

/**
 * Local servers bound to 127.0.0.1 (`next start -H 127.0.0.1`): Next reads our store rewrite
 * (written as http://localhost) as another origin, so it calls this server again with
 * Host: localhost and the visitor's host in x-forwarded-host. Redirecting that second call to
 * the store host loops forever. Returns the visitor's host when this is that second call.
 * Only ever matches loopback hosts, so real domains are untouched.
 */
export function loopbackRewriteHost(
  host: string,
  forwardedHost: string | null,
  pathname: string
): string | null {
  const clean = host.split(":")[0].toLowerCase();
  if (clean !== "localhost" && clean !== "127.0.0.1") return null;
  const [, root, slug] = pathname.split("/");
  if (!slug || !["store", "store-gate", "storefront-holding"].includes(root)) return null;
  if (forwardedHost?.split(":")[0].toLowerCase() !== `${slug.toLowerCase()}.localhost`) return null;
  return forwardedHost;
}

const DEFAULT_ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

/**
 * Storefront URL to open from the dashboard.
 *
 * Production keeps the existing behaviour: a custom domain wins, then
 * `<subdomain>.pixeocommerce.com`. On a local dev host the platform serves stores as
 * `<subdomain>.localhost:<port>`, so the dashboard link must point there instead of the
 * live platform, where a test store does not exist.
 */
export function buildStorefrontUrl(input: {
  subdomain?: string | null;
  customDomain?: string | null;
  /** Host the dashboard is served from, e.g. window.location.host ("localhost:5423"). */
  currentHost?: string | null;
  rootDomain?: string;
}): string | null {
  const subdomain = String(input.subdomain ?? "").trim().replace(/^\.+|\.+$/g, "");
  const host = String(input.currentHost ?? "").trim().replace(/^https?:\/\//i, "");
  const custom = String(input.customDomain ?? "").trim();

  if (host && isLocalDevHost(host) && subdomain) {
    const port = host.split(":")[1];
    return `http://${subdomain}.localhost${port ? `:${port}` : ""}`;
  }

  if (custom) {
    const clean = custom.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${clean}`;
  }

  if (!subdomain) return null;
  return `https://${subdomain}.${input.rootDomain ?? DEFAULT_ROOT_DOMAIN}`;
}

export function shouldBypassCanonicalRedirect(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/favicon") ||
    pathname === "/stall-order" ||
    pathname.startsWith("/stall-order/")
  );
}

export function isPlatformAdminPath(pathname: string): boolean {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/admin");
}

function shouldStayOnSubdomain(pathname: string): boolean {
  if (shouldBypassCanonicalRedirect(pathname)) return true;
  if (pathname.startsWith("/store/")) return true;
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") return true;
  if (pathname === "/orders" || pathname.startsWith("/orders/")) return true;
  if (pathname === "/success" || pathname.startsWith("/success/")) return true;
  if (pathname === "/store-gate" || pathname.startsWith("/store-gate/")) return true;
  if (pathname === "/storefront-holding" || pathname.startsWith("/storefront-holding/")) {
    return true;
  }
  return false;
}

export function mapCorePathToCustomStorefront(pathname: string): string {
  if (
    pathname === "/collections" ||
    pathname.startsWith("/collections/") ||
    pathname === "/cart" ||
    pathname === "/checkout"
  ) {
    return "/shop";
  }
  return pathname || "/";
}

/**
 * Computes the 307 redirect target when a public `*.pixeocommerce.com` store has a
 * headless `custom_storefront_url`. Returns null if the request should stay on the subdomain.
 */
export function externalStorefrontTarget(input: {
  host: string;
  pathname: string;
  search?: string;
  rootDomain: string;
  customStorefrontUrl: string | null | undefined;
  hostedSitePausedAt?: string | null;
  effectiveState?: string | null;
}): string | null {
  const cleanHost = input.host.split(":")[0].toLowerCase();
  const cleanRoot = input.rootDomain.toLowerCase();

  // Rule 2: only platform subdomain hosts (<sub>.pixeocommerce.com), never root or custom domains
  if (!cleanHost.endsWith(`.${cleanRoot}`) || cleanHost === cleanRoot) {
    return null;
  }

  // Rule 3: only public active stores (locked/paused/trashed keep existing gate)
  if (input.effectiveState && input.effectiveState !== "active") {
    return null;
  }

  // Pause redirect while hosted Vercel site is taken offline
  if (input.hostedSitePausedAt) {
    return null;
  }

  // Rule 1: valid https:// URL whose host is not *.pixeocommerce.com and not the current host
  const rawUrl = input.customStorefrontUrl?.trim();
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const targetHost = parsed.hostname.toLowerCase();
  if (!targetHost || targetHost === cleanHost || isPlatformDomainHost(targetHost, cleanRoot)) {
    return null;
  }

  // Rule 4: paths that must remain on the subdomain
  if (shouldStayOnSubdomain(input.pathname)) {
    return null;
  }

  // Rule 6: owner preview escape hatch
  const search = input.search || "";
  if (search) {
    const query = new URLSearchParams(search);
    if (query.get("pixeo_preview") === "theme") {
      return null;
    }
  }

  // Rule 5: preserve path & query, mapping Core-only commerce paths to /shop
  const mappedPath = mapCorePathToCustomStorefront(input.pathname);
  return `${parsed.origin}${mappedPath}${search}`;
}

export function resolveHostRouting(params: {
  host: string;
  pathname: string;
  search?: string;
  rootDomain: string;
  resolvedHost: ResolvedHostRecord | null;
}): HostRoutingDecision {
  const cleanHost = params.host.split(":")[0].toLowerCase();
  const { pathname, search, rootDomain, resolvedHost } = params;
  const isCustomDomain =
    !isPlatformDomainHost(cleanHost, rootDomain) && !isLocalDevHost(cleanHost);

  // Never serve /dashboard or /admin on a custom domain
  if (isCustomDomain && isPlatformAdminPath(pathname)) {
    return {
      action: "redirect_platform",
      targetHost: `dashboard.${rootDomain}`,
      status: 308,
    };
  }

  if (!resolvedHost) {
    return { action: "next" };
  }

  if (!shouldBypassCanonicalRedirect(pathname)) {
    const strippedPath = stripStorePrefix(pathname, resolvedHost.subdomain);
    const primary = resolvedHost.primary_domain?.toLowerCase() ?? null;
    if (primary && cleanHost !== primary) {
      return {
        action: "redirect_primary",
        targetHost: primary,
        ...(strippedPath ? { pathname: strippedPath } : {}),
        status: 308,
      };
    }

    const externalTarget = externalStorefrontTarget({
      host: cleanHost,
      pathname,
      search,
      rootDomain,
      customStorefrontUrl: resolvedHost.custom_storefront_url,
      hostedSitePausedAt: resolvedHost.hosted_site_paused_at,
      effectiveState: resolvedHost.effective_state ?? resolvedHost.public_status,
    });
    if (externalTarget) {
      return {
        action: "redirect_external",
        targetUrl: externalTarget,
        status: 307,
      };
    }

    if (strippedPath) {
      return {
        action: "redirect_short_path",
        pathname: strippedPath,
        status: 308,
      };
    }

    if (!pathname.startsWith("/store/")) {
      return {
        action: "rewrite_store",
        subdomain: resolvedHost.subdomain,
        publicStatus: resolvedHost.public_status || "active",
        isCustomDomain,
      };
    }
  }

  return { action: "next" };
}
