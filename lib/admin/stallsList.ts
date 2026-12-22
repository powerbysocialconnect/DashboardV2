/**
 * Helpers for Admin > Stalls & Reports rows: connected custom domain lookup,
 * public "Open stall" URL resolution, and stall search matching.
 *
 * Plain logic so it can be unit tested.
 */

export type StallDomainRecord = {
  domain: string;
  is_primary?: boolean | null;
  verification_status?: string | null;
  ssl_status?: string | null;
};

export type ResolvedStallDomain = {
  /** Custom domain to display in the row when any non-removed domain exists. */
  customDomain: string | null;
  verificationStatus: string | null;
  sslStatus: string | null;
  /** True only when the domain is verified and SSL is active (safe for "Open stall"). */
  working: boolean;
  /** All non-removed custom domain names for search matching. */
  allDomains: string[];
};

function isWorkingDomain(d: StallDomainRecord): boolean {
  return d.verification_status === "verified" && d.ssl_status === "active";
}

function cleanDomain(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

/**
 * Picks the stall's best connected custom domain from its non-removed store_domains rows.
 * Prefers a working primary domain, then any working domain, then primary, then first verified,
 * then first non-removed domain.
 */
export function resolveStallDomain(
  domains: StallDomainRecord[] | null | undefined
): ResolvedStallDomain {
  const active = (domains ?? []).filter(
    (d) => d && d.verification_status !== "removed" && cleanDomain(d.domain).length > 0
  );
  if (active.length === 0) {
    return {
      customDomain: null,
      verificationStatus: null,
      sslStatus: null,
      working: false,
      allDomains: [],
    };
  }

  const best =
    active.find((d) => d.is_primary && isWorkingDomain(d)) ??
    active.find((d) => isWorkingDomain(d)) ??
    active.find((d) => d.is_primary) ??
    active.find((d) => d.verification_status === "verified") ??
    active[0];

  const working = isWorkingDomain(best);
  return {
    customDomain: cleanDomain(best.domain),
    verificationStatus: best.verification_status ?? null,
    sslStatus: best.ssl_status ?? null,
    working,
    allDomains: Array.from(new Set(active.map((d) => cleanDomain(d.domain)))),
  };
}

/**
 * Public URL for the "Open stall" button: uses a working custom domain when available,
 * otherwise falls back to https://<subdomain>.pixeocommerce.com.
 */
export function stallPublicUrl(input: {
  subdomain?: string | null;
  customDomain?: string | null;
  customDomainWorking?: boolean;
}): string | null {
  const custom = cleanDomain(input.customDomain);
  if (custom && input.customDomainWorking) {
    return `https://${custom}`;
  }
  const sub = (input.subdomain ?? "").trim().toLowerCase();
  if (sub) {
    return `https://${sub}.pixeocommerce.com`;
  }
  return null;
}

/** Case-insensitive search across name, subdomain, owner email/name, and custom domains. */
export function matchesAdminStallSearch(
  stall: {
    name?: string | null;
    subdomain?: string | null;
    owner_email?: string | null;
    owner_name?: string | null;
    custom_domain?: string | null;
    all_domains?: string[] | null;
  },
  rawSearch: string
): boolean {
  const q = rawSearch.trim().toLowerCase();
  if (!q) return true;
  const parts = [
    stall.name ?? "",
    stall.subdomain ?? "",
    stall.owner_email ?? "",
    stall.owner_name ?? "",
    stall.custom_domain ?? "",
    ...(stall.all_domains ?? []),
  ];
  return parts.join(" ").toLowerCase().includes(q);
}
