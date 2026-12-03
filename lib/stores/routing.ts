export interface ResolvedHostRecord {
  store_id: string;
  subdomain: string;
  public_status: string;
  primary_domain: string | null;
}

export type HostRoutingDecision =
  | { action: "redirect_platform"; targetHost: string; status: 308 }
  | { action: "redirect_primary"; targetHost: string; status: 308 }
  | {
      action: "rewrite_store";
      subdomain: string;
      publicStatus: string;
      isCustomDomain: boolean;
    }
  | { action: "next" };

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

export function shouldBypassCanonicalRedirect(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/favicon")
  );
}

export function isPlatformAdminPath(pathname: string): boolean {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/admin");
}

export function resolveHostRouting(params: {
  host: string;
  pathname: string;
  rootDomain: string;
  resolvedHost: ResolvedHostRecord | null;
}): HostRoutingDecision {
  const cleanHost = params.host.split(":")[0].toLowerCase();
  const { pathname, rootDomain, resolvedHost } = params;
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
    const primary = resolvedHost.primary_domain?.toLowerCase() ?? null;
    if (primary && cleanHost !== primary) {
      return {
        action: "redirect_primary",
        targetHost: primary,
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
