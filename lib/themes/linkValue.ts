export type LinkTargetType = "page" | "category" | "product" | "post" | "custom";

export interface StructuredLinkValue {
  type: LinkTargetType;
  id?: string | null;
  url: string;
  label?: string;
}

export const MAX_LINK_URL_LENGTH = 2048;

export const LINK_TYPE_LABELS: Record<LinkTargetType, string> = {
  page: "Page",
  category: "Category",
  product: "Product",
  post: "Blog post",
  custom: "Custom link",
};

const SAFE_RELATIVE_URL_RE = /^\/(?![/\\])[^\s]*$/;
const SAFE_HASH_URL_RE = /^#[a-zA-Z0-9_-][a-zA-Z0-9_.:-]*$/;
const SAFE_HTTPS_URL_RE = /^https:\/\/[^\s]+$/i;
const SAFE_HTTP_OR_HTTPS_URL_RE = /^https?:\/\/[^\s]+$/i;
const SAFE_CONTACT_URL_RE = /^(mailto:[^\s]+|tel:[+\d().\-\s]+)$/i;

const VALID_LINK_TYPES = new Set<string>(["page", "category", "product", "post", "custom"]);

/**
 * Validates that a storefront link URL cannot execute script, exceed a sensible length limit,
 * or perform protocol-relative open redirects. Allows saved http:// links so existing menus,
 * pages, and logo strips keep rendering; use isSafeCustomLinkInput for new editor input.
 * Empty string is allowed (optional link).
 */
export function isSafeLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_LINK_URL_LENGTH) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (SAFE_RELATIVE_URL_RE.test(trimmed)) return true;
  if (SAFE_HASH_URL_RE.test(trimmed)) return true;
  if (SAFE_CONTACT_URL_RE.test(trimmed)) return true;
  if (SAFE_HTTP_OR_HTTPS_URL_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.hostname.length > 0;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Stricter validator for NEW custom links entered in the editor: enforces https://
 * for external URLs (still allowing relative /, #anchor, mailto:, tel:, and empty).
 */
export function isSafeCustomLinkInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!isSafeLinkUrl(trimmed)) return false;
  if (/^http:\/\//i.test(trimmed)) return false;
  if (SAFE_HTTPS_URL_RE.test(trimmed)) return true;
  return SAFE_RELATIVE_URL_RE.test(trimmed) || SAFE_HASH_URL_RE.test(trimmed) || SAFE_CONTACT_URL_RE.test(trimmed);
}

/** True when a stored value is a structured link reference object. */
export function isStructuredLinkValue(value: unknown): value is StructuredLinkValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return typeof rec.type === "string" && VALID_LINK_TYPES.has(rec.type) && typeof rec.url === "string";
}

/** Friendly label for common built-in / starter storefront & website paths and stall section jumps. */
export function builtInLinkLabel(url: string): string | null {
  const clean = url.trim().toLowerCase();
  if (clean === "/") return "Home";
  if (clean === "/shop") return "All products";
  if (clean === "/collections/all") return "Shop all";
  if (clean === "/blog") return "Blog";
  if (clean === "/book") return "Booking page";
  if (clean === "/contact") return "Contact";
  if (clean === "/work") return "Work";
  if (clean === "/about") return "About";
  if (clean === "/services") return "Services";
  if (clean === "/projects") return "Projects";
  if (clean === "#lfb-arrivals" || clean === "/#lfb-arrivals") return "New Arrivals section";
  if (clean === "#lfb-hype" || clean === "/#lfb-hype") return "Shop the Hype section";
  if (clean === "#lfb-hype-2" || clean === "/#lfb-hype-2") return "Second product row section";
  if (clean === "#lfb-hype-3" || clean === "/#lfb-hype-3") return "Third product row section";
  if (clean === "#lfb-looks" || clean === "/#lfb-looks") return "IRL Looks section";
  if (clean === "#lfb-promo" || clean === "/#lfb-promo") return "Promo banner section";
  if (clean === "#lfb-collection" || clean === "/#lfb-collection") return "Collection edit section";
  return null;
}

export interface LinkPickerModeConfig {
  mode: "stall" | "website" | "shop";
  visibleTabs: Array<"all" | LinkTargetType>;
  allowCustomFooter: boolean;
  placeholder: string;
  allSearchPlaceholder: string;
}

/**
 * Shared link picker mode rules for stall vs shop vs website stores.
 * Stalls have no pages, blog posts, or custom link tab — only All products, Categories, and Products.
 */
export function resolveLinkPickerConfig(params: {
  isStall?: boolean;
  isWebsite?: boolean;
  hasBlog?: boolean;
  allowedTypes?: LinkTargetType[];
}): LinkPickerModeConfig {
  const allowed = params.allowedTypes ?? (["page", "category", "product", "post", "custom"] as LinkTargetType[]);
  if (params.isStall) {
    const filtered = allowed.filter((t) => t === "category" || t === "product");
    return {
      mode: "stall",
      visibleTabs: filtered.length > 0 ? ["all", ...filtered] : ["all"],
      allowCustomFooter: false,
      placeholder: "Choose a product or category",
      allSearchPlaceholder: "Search products and categories...",
    };
  }
  if (params.isWebsite) {
    const filtered = allowed.filter((t) => {
      if (t === "category" || t === "product") return false;
      if (!params.hasBlog && t === "post") return false;
      return true;
    });
    const hasSearchable = filtered.some((t) => t !== "custom");
    return {
      mode: "website",
      visibleTabs: hasSearchable ? ["all", ...filtered] : filtered,
      allowCustomFooter: allowed.includes("custom"),
      placeholder: "Choose a website page or custom link",
      allSearchPlaceholder: "Search website pages or posts...",
    };
  }
  const filtered = allowed.filter((t) => {
    if (!params.hasBlog && t === "post") return false;
    return true;
  });
  const hasSearchable = filtered.some((t) => t !== "custom");
  return {
    mode: "shop",
    visibleTabs: hasSearchable ? ["all", ...filtered] : filtered,
    allowCustomFooter: allowed.includes("custom"),
    placeholder: "Choose a page, category, product, or custom link",
    allSearchPlaceholder: "Search pages, categories, products...",
  };
}

/**
 * Resolves either a legacy plain string URL or a StructuredLinkValue object
 * into a safe storefront URL string.
 */
export function resolveLinkUrl(
  value: string | StructuredLinkValue | null | undefined
): string {
  if (!value) return "";
  const raw = typeof value === "string" ? value : typeof value.url === "string" ? value.url : "";
  const trimmed = raw.trim();
  return isSafeLinkUrl(trimmed) ? trimmed : "";
}

export function normalizeLinkValue(
  value: string | StructuredLinkValue | null | undefined
): StructuredLinkValue {
  if (!value) {
    return { type: "custom", id: null, url: "" };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    const safeUrl = isSafeLinkUrl(trimmed) ? trimmed : "";
    const builtIn = builtInLinkLabel(safeUrl);
    return {
      type: builtIn ? "page" : "custom",
      id: null,
      url: safeUrl,
      ...(builtIn ? { label: builtIn } : {}),
    };
  }
  const type: LinkTargetType = VALID_LINK_TYPES.has(value.type) ? value.type : "custom";
  const url = typeof value.url === "string" && isSafeLinkUrl(value.url.trim()) ? value.url.trim() : "";
  const id = typeof value.id === "string" && value.id.trim() ? value.id.trim() : null;
  const label = typeof value.label === "string" && value.label.trim() ? value.label.trim().slice(0, 160) : undefined;
  return {
    type,
    id,
    url,
    ...(label ? { label } : {}),
  };
}

/**
 * Recursively replaces any StructuredLinkValue objects inside a section config
 * tree with their safe URL string (used for editor preview rendering so theme
 * renderers always receive plain strings).
 */
export function flattenStructuredLinks<T>(value: T): T {
  if (isStructuredLinkValue(value)) {
    return resolveLinkUrl(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const flat = flattenStructuredLinks(item);
      if (flat !== item) changed = true;
      return flat;
    });
    return (changed ? next : value) as unknown as T;
  }
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      const flat = flattenStructuredLinks(v);
      if (flat !== v) changed = true;
      out[k] = flat;
    }
    return (changed ? out : value) as unknown as T;
  }
  return value;
}

export interface PageLinkCandidate {
  type: "page";
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  hint?: string;
  fixed?: boolean;
}

/**
 * Merges built-in pages (Home, Shop all, Blog when live) with published owner pages:
 * - Emits storefront page paths at `/<slug>` (matching `app/store/[subdomain]/[slug]/page.tsx`).
 * - Suppresses an owner page whose `/<slug>` is already served by a built-in route
 *   (e.g. `/blog` when built-in Blog is active) so owners never see duplicates.
 * - Adds a subtle "Your page" hint on any remaining custom page that shares a title
 *   with a built-in page (e.g. a custom page titled "Blog" at `/journal`).
 */
export function mergeBuiltInAndCustomPages(
  builtIns: PageLinkCandidate[],
  customPages: Array<{ id: string; title: string; slug: string }>,
  options: { hasBlog: boolean }
): PageLinkCandidate[] {
  const builtInTitles = new Set(builtIns.map((p) => p.label.trim().toLowerCase()));
  const builtInHrefs = new Set(builtIns.map((p) => p.href.trim().toLowerCase()));
  const mergedCustom: PageLinkCandidate[] = [];

  for (const p of customPages) {
    const slug = p.slug?.trim().replace(/^\/+/, "");
    if (!slug) continue;
    const href = `/${slug}`;
    const hrefLower = href.toLowerCase();
    if (builtInHrefs.has(hrefLower)) continue;
    if (options.hasBlog && hrefLower === "/blog") continue;

    const titleLower = p.title.trim().toLowerCase();
    mergedCustom.push({
      type: "page",
      id: p.id,
      label: p.title,
      href,
      subtitle: href,
      ...(builtInTitles.has(titleLower) ? { hint: "Your page" } : {}),
    });
  }

  return [...builtIns, ...mergedCustom];
}
