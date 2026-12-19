import dns from "node:dns/promises";
import net from "node:net";
import { sanitizeImportHtml } from "./csv";
import { slugifyHandle } from "./parsers";
import type {
  NormalizedImportOption,
  NormalizedImportProduct,
  NormalizedImportVariant,
  ParsedImportBundle,
} from "./types";

const USER_AGENT = "PixeoCommerce-StoreImport/1.0 (+https://pixeocommerce.com)";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const MAX_PAGES = 10; // up to 2,500 Shopify products or 1,000 Woo products per link import
const MAX_JSON_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB cap per JSON page

/**
 * Streams a fetch Response body up to `maxBytes` and aborts immediately if exceeded
 * (even when Content-Length is missing or spoofed).
 */
export async function readResponseBufferWithLimit(
  res: Response,
  maxBytes: number
): Promise<Buffer> {
  const contentLength = Number.parseInt(res.headers.get("content-length") || "", 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`Response exceeded maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
  }

  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Response exceeded maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(`Response exceeded maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true; // cloud metadata / link-local
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 192 && parts[1] === 0 && parts[2] === 0) return true; // 192.0.0.0/24 IETF protocol assignments
    if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return true; // 198.18.0.0/15 benchmarking
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true; // CGNAT
    if (parts[0] >= 224) return true; // 224.0.0.0+ multicast & reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) return true;
    if (lower.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

/**
 * Validates that a user-supplied store URL is public https/http and does not resolve
 * to localhost, RFC1918 private ranges, or cloud metadata IPs (SSRF protection).
 */
export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    const withProto = /^https?:\/\//i.test(rawUrl.trim())
      ? rawUrl.trim()
      : `https://${rawUrl.trim()}`;
    parsed = new URL(withProto);
  } catch {
    throw new Error("Enter a valid store web address (for example, yourstore.com).");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only https:// or http:// store web addresses are supported.");
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error("Custom port numbers are not supported for store imports.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Local or private web addresses cannot be imported.");
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private IP addresses cannot be imported.");
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new Error(`We couldn't reach ${host}. Check the web address and try again.`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Private network addresses cannot be imported.");
    }
  }

  return parsed;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * SSRF-checked fetch with redirect validation, 10s timeout, and polite 429 retry/backoff.
 */
export async function safePublicFetch(
  rawUrl: string,
  opts?: { accept?: string; maxRetries?: number }
): Promise<Response> {
  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();
  const maxRetries = opts?.maxRetries ?? 2;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let redirects = 0;
    let urlToFetch = currentUrl;

    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(urlToFetch, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: opts?.accept ?? "application/json",
          },
          redirect: "manual",
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc || redirects >= MAX_REDIRECTS) {
          throw new Error("Too many redirects while checking this store.");
        }
        const nextUrl = new URL(loc, urlToFetch).toString();
        await assertSafePublicUrl(nextUrl);
        urlToFetch = nextUrl;
        redirects += 1;
        continue;
      }

      // Polite backoff on 429 Too Many Requests (e.g. Shopify storefront rate limits)
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = Number.parseInt(res.headers.get("retry-after") || "", 10);
        const waitMs = Number.isFinite(retryAfter)
          ? Math.min(retryAfter * 1000, 5000)
          : 1000 * (attempt + 1);
        await sleep(waitMs);
        currentUrl = urlToFetch;
        break;
      }

      return res;
    }
  }

  throw new Error("This store asked us to slow down. Try again in a moment, or upload your export file instead.");
}

interface ShopifyJsonProduct {
  id: number;
  title: string;
  handle: string;
  body_html?: string | null;
  vendor?: string | null;
  product_type?: string | null;
  tags?: string[] | string;
  images?: Array<{ src?: string }>;
  options?: Array<{ name: string; values: string[] }>;
  variants?: Array<{
    sku?: string | null;
    price?: string;
    compare_at_price?: string | null;
    available?: boolean;
    grams?: number;
    option1?: string | null;
    option2?: string | null;
    option3?: string | null;
    featured_image?: { src?: string } | null;
  }>;
}

export function normalizeShopifyProductsJson(
  rawProducts: ShopifyJsonProduct[],
  collectionsByProductId?: Map<number, string[]>
): ParsedImportBundle {
  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();

  for (const p of rawProducts) {
    const title = (p.title || "").trim();
    if (!title) continue;

    const tags = Array.isArray(p.tags)
      ? p.tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof p.tags === "string"
        ? p.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : [];

    const categories: string[] = [];
    if (p.product_type?.trim()) {
      categories.push(p.product_type.trim());
      categorySet.add(p.product_type.trim());
    }
    for (const col of collectionsByProductId?.get(p.id) ?? []) {
      if (!categories.includes(col)) {
        categories.push(col);
        categorySet.add(col);
      }
    }

    const imageUrls = (p.images ?? [])
      .map((i) => i.src?.trim())
      .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));

    const rawOptions = (p.options ?? []).filter(
      (o) => o.name && o.name.toLowerCase() !== "title"
    );
    const options: NormalizedImportOption[] = rawOptions.map((o) => ({
      name: o.name,
      values: (o.values ?? []).map((v) => String(v).trim()).filter(Boolean),
    }));

    const variants: NormalizedImportVariant[] = (p.variants ?? []).slice(0, 100).map((v, idx) => {
      const price = Number.parseFloat(v.price || "0") || 0;
      const compareAt = v.compare_at_price ? Number.parseFloat(v.compare_at_price) : null;
      const optMap: Record<string, string> = {};
      const vals = [v.option1, v.option2, v.option3];
      for (let oi = 0; oi < options.length; oi += 1) {
        const val = vals[oi];
        if (val && val.toLowerCase() !== "default title") {
          optMap[options[oi].name] = val;
        }
      }
      return {
        options: optMap,
        sku: v.sku?.trim() || null,
        price,
        compareAtPrice: compareAt && compareAt > price ? compareAt : null,
        stock: v.available === false ? 0 : 10,
        weight: typeof v.grams === "number" && v.grams > 0 ? Math.round((v.grams / 1000) * 1000) / 1000 : null,
        imageUrl: v.featured_image?.src || null,
        isDefault: idx === 0,
      };
    });

    const firstVar = variants[0];
    const handle = slugifyHandle(p.handle || title);

    products.push({
      externalKey: p.handle || String(p.id),
      name: title,
      description: sanitizeImportHtml(p.body_html || ""),
      handle,
      price: firstVar?.price ?? 0,
      compareAtPrice: firstVar?.compareAtPrice ?? null,
      sku: firstVar?.sku ?? null,
      brand: p.vendor?.trim() || null,
      productType: p.product_type?.trim() || null,
      tags,
      weight: firstVar?.weight ?? null,
      stock: firstVar?.stock ?? 0,
      // Shopify public products.json never exposes exact stock counts
      trackInventory: false,
      imageUrls,
      categories,
      oldPaths: [`/products/${p.handle || handle}`],
      options,
      variants: options.length > 0 ? variants : [],
    });
  }

  return {
    source: "shopify",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings: [
      "Stock counts are not public on Shopify store links, so stock tracking is turned off for imported products. You can turn it on anytime or upload your Shopify export file instead.",
    ],
  };
}

export async function fetchShopifyStoreByLink(storeUrl: string): Promise<ParsedImportBundle> {
  const base = await assertSafePublicUrl(storeUrl);
  const origin = base.origin;
  const allProducts: ShopifyJsonProduct[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const res = await safePublicFetch(`${origin}/products.json?limit=250&page=${page}`);
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      throw new Error(
        "This store doesn't share its public product list (it may be password-protected or custom-built). Upload your Shopify export file (.csv) instead."
      );
    }
    if (!res.ok) {
      throw new Error(`Could not read products from ${base.hostname} (status ${res.status}). Upload your export file instead.`);
    }
    const rawBuf = await readResponseBufferWithLimit(res, MAX_JSON_RESPONSE_BYTES);
    let data: { products?: ShopifyJsonProduct[] } | null = null;
    try {
      data = JSON.parse(rawBuf.toString("utf8")) as { products?: ShopifyJsonProduct[] };
    } catch {
      data = null;
    }
    const batch = Array.isArray(data?.products) ? data.products : [];
    if (batch.length === 0) break;
    allProducts.push(...batch);
    if (batch.length < 250) break;
  }

  if (allProducts.length === 0) {
    throw new Error(
      "We didn't find any public products at that web address. Upload your Shopify export file (.csv) instead."
    );
  }

  return normalizeShopifyProductsJson(allProducts);
}

interface WooStoreApiProduct {
  id: number;
  name: string;
  slug?: string;
  sku?: string;
  description?: string;
  short_description?: string;
  prices?: {
    price?: string;
    regular_price?: string;
    sale_price?: string;
    currency_code?: string;
    currency_minor_unit?: number;
  };
  images?: Array<{ src?: string }>;
  categories?: Array<{ name?: string }>;
  tags?: Array<{ name?: string }>;
  is_in_stock?: boolean;
}

export function normalizeWooStoreApiProducts(rawProducts: WooStoreApiProduct[]): ParsedImportBundle {
  const products: NormalizedImportProduct[] = [];
  const categorySet = new Set<string>();
  let sourceCurrency: string | null = null;

  for (const p of rawProducts) {
    const name = (p.name || "").trim();
    if (!name) continue;

    const minorUnit = p.prices?.currency_minor_unit ?? 2;
    const divisor = Math.pow(10, minorUnit);
    const parseMinor = (val?: string) => {
      if (!val) return null;
      const n = Number.parseInt(val, 10);
      return Number.isFinite(n) ? Math.round((n / divisor) * 100) / 100 : null;
    };

    if (!sourceCurrency && p.prices?.currency_code) {
      sourceCurrency = p.prices.currency_code.toUpperCase();
    }

    const regularPrice = parseMinor(p.prices?.regular_price) ?? parseMinor(p.prices?.price) ?? 0;
    const salePrice = parseMinor(p.prices?.sale_price);
    const effectivePrice = salePrice !== null && salePrice < regularPrice ? salePrice : regularPrice;
    const compareAtPrice = salePrice !== null && salePrice < regularPrice ? regularPrice : null;

    const categories = (p.categories ?? [])
      .map((c) => c.name?.trim())
      .filter((c): c is string => Boolean(c));
    for (const c of categories) categorySet.add(c);

    const tags = (p.tags ?? [])
      .map((t) => t.name?.trim())
      .filter((t): t is string => Boolean(t));

    const imageUrls = (p.images ?? [])
      .map((i) => i.src?.trim())
      .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));

    const handle = slugifyHandle(p.slug || name);

    products.push({
      externalKey: p.sku?.trim() || p.slug || String(p.id),
      name,
      description: sanitizeImportHtml(p.description || p.short_description || ""),
      handle,
      price: effectivePrice,
      compareAtPrice,
      salePrice: compareAtPrice ? effectivePrice : null,
      sku: p.sku?.trim() || null,
      tags,
      stock: p.is_in_stock === false ? 0 : 10,
      trackInventory: false,
      imageUrls,
      categories,
      oldPaths: [`/product/${p.slug || handle}`],
      options: [],
      variants: [],
      sourceCurrency,
    });
  }

  return {
    source: "woocommerce",
    products,
    categories: Array.from(categorySet).map((path) => ({ path })),
    warnings: [
      "WooCommerce store links don't share exact stock counts or private drafts. Upload your WooCommerce export file (.csv) if you need full stock and variation details.",
    ],
    sourceCurrency,
  };
}

export async function fetchWooStoreByLink(storeUrl: string): Promise<ParsedImportBundle> {
  const base = await assertSafePublicUrl(storeUrl);
  const origin = base.origin;
  const allProducts: WooStoreApiProduct[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const res = await safePublicFetch(
      `${origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`
    );
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      throw new Error(
        "This WooCommerce store doesn't share its public product API. Upload your WooCommerce export file (.csv) instead."
      );
    }
    if (!res.ok) {
      throw new Error(`Could not read products from ${base.hostname} (status ${res.status}). Upload your export file instead.`);
    }
    const rawBuf = await readResponseBufferWithLimit(res, MAX_JSON_RESPONSE_BYTES);
    let batch: WooStoreApiProduct[] | null = null;
    try {
      batch = JSON.parse(rawBuf.toString("utf8")) as WooStoreApiProduct[];
    } catch {
      batch = null;
    }
    if (!Array.isArray(batch) || batch.length === 0) break;
    allProducts.push(...batch);
    if (batch.length < 100) break;
  }

  if (allProducts.length === 0) {
    throw new Error(
      "We didn't find any public products at that web address. Upload your WooCommerce export file (.csv) instead."
    );
  }

  return normalizeWooStoreApiProducts(allProducts);
}
