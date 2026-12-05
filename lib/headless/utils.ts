// Store access can change at any time, including after a public response.
export const HEADLESS_READ_CACHE_HEADER = "no-store, private";
export const HEADLESS_NO_STORE_HEADER = "no-store";

export function slugifyProductName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeOrigin(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProtocol).origin;
  } catch {
    return null;
  }
}

export function buildHeadlessCorsHeaders(
  request: Request,
  customStorefrontUrl: string | null | undefined,
  verifiedDomains?: string[] | null
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
  };

  const requestOrigin = request.headers.get("origin");
  if (!requestOrigin) return headers;

  const allowedOrigins = new Set<string>();
  const customOrigin = normalizeOrigin(customStorefrontUrl);
  if (customOrigin) allowedOrigins.add(customOrigin);

  if (Array.isArray(verifiedDomains)) {
    for (const d of verifiedDomains) {
      const origin = normalizeOrigin(d);
      if (origin) allowedOrigins.add(origin);
    }
  }

  if (allowedOrigins.has(requestOrigin)) {
    headers["Access-Control-Allow-Origin"] = requestOrigin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, X-PXC-Storefront-Token";
    headers["Access-Control-Max-Age"] = "86400";
  }

  return headers;
}
