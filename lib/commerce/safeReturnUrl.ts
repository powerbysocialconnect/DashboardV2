const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "pixeocommerce.com";

export interface StoreOriginInput {
  subdomain?: string | null;
  custom_storefront_url?: string | null;
  verified_domains?: string[] | null;
}

export function allowedOrigins(store: StoreOriginInput): string[] {
  const out = new Set<string>();
  if (store.subdomain) {
    out.add(`https://${store.subdomain}.${ROOT_DOMAIN}`);
  }
  if (Array.isArray(store.verified_domains)) {
    for (const rawDomain of store.verified_domains) {
      const host = String(rawDomain || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
      if (!host) continue;
      out.add(`https://${host}`);
      if (host.startsWith("www.")) {
        out.add(`https://${host.slice(4)}`);
      } else if (host.split(".").length === 2) {
        out.add(`https://www.${host}`);
      }
    }
  }
  if (store.custom_storefront_url) {
    try {
      out.add(new URL(store.custom_storefront_url).origin);
    } catch {
      /* ignore invalid stored custom_storefront_url */
    }
  }
  if (process.env.NODE_ENV !== "production") {
    out.add("http://localhost:3000");
  }
  return Array.from(out);
}

function appendCheckoutSessionPlaceholder(rawUrl: string): string {
  if (rawUrl.includes("{CHECKOUT_SESSION_ID}")) {
    return rawUrl;
  }
  const hashIndex = rawUrl.indexOf("#");
  const base = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : rawUrl.slice(hashIndex);
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}session_id={CHECKOUT_SESSION_ID}${hash}`;
}

/**
 * http is accepted in a production build only for the local preview: the platform root domain is
 * exactly "localhost" and the address is localhost or a *.localhost host. Real sites stay https only.
 * The caller still requires the origin to be on the store's own allowed list.
 */
function isLocalPreviewHttp(u: URL): boolean {
  if (u.protocol !== "http:") return false;
  if ((process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "pixeocommerce.com") !== "localhost") return false;
  const host = u.hostname.toLowerCase();
  return host === "localhost" || host.endsWith(".localhost");
}

export interface SafeReturnUrlResult {
  url: string;
  rejected: boolean;
}

/**
 * Validates a caller-supplied return URL against the store's own origins.
 * Preserves literal `{CHECKOUT_SESSION_ID}` placeholders without URL-encoding braces.
 */
export function resolveSafeReturnUrl(
  candidate: unknown,
  store: StoreOriginInput,
  fallbackOrigin: string,
  fallbackPath: string,
  options?: { requireSessionIdPlaceholder?: boolean }
): SafeReturnUrlResult {
  const allowed = allowedOrigins(store);
  const hasCandidate = typeof candidate === "string" && candidate.trim().length > 0;

  if (typeof candidate === "string" && candidate.length > 0 && candidate.length <= 2000) {
    try {
      const u = new URL(candidate);
      const protocolOk = u.protocol === "https:" || process.env.NODE_ENV !== "production" || isLocalPreviewHttp(u);
      if (protocolOk && allowed.includes(u.origin)) {
        // Reconstruct without encoding `{CHECKOUT_SESSION_ID}` in query/path
        const safeUrl = candidate.trim();
        return {
          url: options?.requireSessionIdPlaceholder
            ? appendCheckoutSessionPlaceholder(safeUrl)
            : safeUrl,
          rejected: false,
        };
      }
    } catch {
      /* fall through to safe default */
    }
  }

  const base = allowed[0] ?? fallbackOrigin;
  return {
    url: `${base}${fallbackPath}`,
    rejected: hasCandidate,
  };
}

/** Returns the caller's URL only when its origin belongs to this store; else a safe default. */
export function safeReturnUrl(
  candidate: unknown,
  store: StoreOriginInput,
  fallbackOrigin: string,
  fallbackPath: string
): string {
  return resolveSafeReturnUrl(candidate, store, fallbackOrigin, fallbackPath).url;
}
