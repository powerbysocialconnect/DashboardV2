/**
 * Pure helpers for La Famous Boutique's "Shop the Hype" product picker + photo overrides
 * and "Spotted: IRL Looks" link resolution.
 *
 * Kept free of React/browser imports so unit tests can import it directly.
 */

export const LFB_SAMPLE_HYPE_IDS = ["mila", "vera", "lola", "valentina"] as const;
export const LFB_SAMPLE_LOOK_IDS = ["noir", "ruby", "maren", "gala"] as const;

const SAMPLE_HYPE_SET = new Set<string>(LFB_SAMPLE_HYPE_IDS);
const SAMPLE_LOOK_SET = new Set<string>(LFB_SAMPLE_LOOK_IDS);

export const LFB_HYPE_MAX = 4;

/**
 * Normalizes a `hype_row.productIds` value (either modern `string[]` or legacy
 * comma-separated string). On a real stall (`!isSample`), untouched sample IDs
 * never count as an owner's choice.
 */
export function parseHypeProductIds(
  raw: unknown,
  opts?: { isSample?: boolean; max?: number }
): string[] {
  const max = opts?.max ?? LFB_HYPE_MAX;
  const isSample = Boolean(opts?.isSample);
  const rawList: string[] = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === "string")
    : typeof raw === "string"
      ? raw.split(",")
      : [];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!isSample && SAMPLE_HYPE_SET.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(trimmed);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Reads a validated per-product photo override map (`{ [productId]: url }`).
 */
export function parsePhotoOverrides(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.trim();
    if (!key || typeof v !== "string") continue;
    const url = v.trim();
    if (
      url &&
      (/^https?:\/\//i.test(url) || (url.startsWith("/") && !url.startsWith("//")))
    ) {
      out[key] = url;
    }
  }
  return out;
}

function lookupOverride(overrides: Record<string, string>, cardId: string): string {
  if (overrides[cardId]) return overrides[cardId];
  const lower = cardId.toLowerCase();
  for (const [k, v] of Object.entries(overrides)) {
    if (k.toLowerCase() === lower && v) return v;
  }
  return "";
}

/**
 * Resolves the cards shown in "Shop the Hype".
 * - When the owner picked nothing (or only legacy sample IDs on a real stall):
 *   returns the newest products up to `max` (including when there are 4 or fewer),
 *   with `isAutomatic: true`.
 * - When the owner picked products: returns only matching live cards in their chosen
 *   order, dropping hidden/deleted ones without a gap or crash, and applying any
 *   per-product photo override for this section only.
 */
export function resolveHypeCards<T extends { id: string; image: string }>(
  allCards: T[],
  rawIds: unknown,
  rawPhotoOverrides: unknown,
  opts?: { isSample?: boolean; max?: number; excludeIds?: Iterable<string> }
): { cards: T[]; isAutomatic: boolean } {
  const max = opts?.max ?? LFB_HYPE_MAX;
  const isSample = Boolean(opts?.isSample);
  const overrides = parsePhotoOverrides(rawPhotoOverrides);
  const ids = parseHypeProductIds(rawIds, { isSample, max });
  const excludeSet = new Set<string>();
  if (opts?.excludeIds) {
    for (const id of opts.excludeIds) {
      const lower = id.trim().toLowerCase();
      if (lower) excludeSet.add(lower);
    }
  }

  const applyOverride = (card: T): T => {
    const overrideUrl = lookupOverride(overrides, card.id);
    if (!overrideUrl || overrideUrl === card.image) return card;
    return { ...card, image: overrideUrl };
  };

  const pickWithExclusions = (pool: T[]): T[] => {
    if (excludeSet.size === 0) return pool.slice(0, max);
    const fresh: T[] = [];
    const skipped: T[] = [];
    for (const card of pool) {
      if (excludeSet.has(card.id.toLowerCase())) skipped.push(card);
      else fresh.push(card);
    }
    if (fresh.length >= max) return fresh.slice(0, max);
    return [...fresh, ...skipped].slice(0, max);
  };

  if (ids.length === 0) {
    if (isSample) {
      const sampleMap = new Map(allCards.map((c) => [c.id.toLowerCase(), c]));
      const samplePicked = LFB_SAMPLE_HYPE_IDS.map((id) => sampleMap.get(id)).filter(
        (c): c is T => Boolean(c)
      );
      if (samplePicked.length > 0 && excludeSet.size === 0) {
        return { cards: samplePicked.slice(0, max).map(applyOverride), isAutomatic: true };
      }
      if (samplePicked.length > 0) {
        const picked = pickWithExclusions(allCards);
        return { cards: picked.map(applyOverride), isAutomatic: true };
      }
    }
    return { cards: pickWithExclusions(allCards).map(applyOverride), isAutomatic: true };
  }

  const byId = new Map(allCards.map((c) => [c.id.toLowerCase(), c]));
  const picked: T[] = [];
  for (const id of ids) {
    const match = byId.get(id.toLowerCase());
    if (match) picked.push(applyOverride(match));
  }
  return { cards: picked.slice(0, max), isAutomatic: false };
}

export type LookAction<T> =
  | { kind: "quick_shop"; card: T }
  | { kind: "href"; href: string }
  | { kind: "none" };

function matchCardByHref<T extends { id: string; handle?: string | null; href: string }>(
  href: string,
  allCards: T[]
): T | null {
  const normalized = href.trim().toLowerCase();
  if (!normalized) return null;

  const exactHref = allCards.find((c) => c.href.trim().toLowerCase() === normalized);
  if (exactHref) return exactHref;

  const prodMatch = normalized.match(/^\/(?:product|products)\/([^/?#]+)/);
  if (prodMatch) {
    const key = decodeURIComponent(prodMatch[1]).toLowerCase();
    return (
      allCards.find((c) => {
        if (c.id.toLowerCase() === key) return true;
        if (c.handle && c.handle.trim().toLowerCase() === key) return true;
        const cardMatch = c.href.trim().toLowerCase().match(/^\/(?:product|products)\/([^/?#]+)/);
        return cardMatch ? decodeURIComponent(cardMatch[1]).toLowerCase() === key : false;
      }) ?? null
    );
  }
  return null;
}

/**
 * Resolves the action for a "Spotted: IRL Looks" button.
 * - No `allCards[0]` fallback!
 * - Product link (live): opens quick shop for THAT product; sold product goes to its item page.
 * - Category (`/shop?cat=...`) or All products (`/shop`): navigates to that href.
 * - Empty, sample ID on a real stall, or removed product: returns `{ kind: "none" }`.
 */
export function resolveLookAction<T extends { id: string; handle?: string | null; href: string; sold?: boolean }>(
  rawLink: unknown,
  legacyProductId: unknown,
  allCards: T[],
  opts?: { isSample?: boolean }
): LookAction<T> {
  const isSample = Boolean(opts?.isSample);
  const link = typeof rawLink === "string" ? rawLink.trim() : "";
  const legacyId = typeof legacyProductId === "string" ? legacyProductId.trim() : "";

  if (link) {
    if (/^\/(?:product|products)\//i.test(link)) {
      const card = matchCardByHref(link, allCards);
      if (!card) return { kind: "none" };
      if (card.sold) return { kind: "href", href: card.href };
      return { kind: "quick_shop", card };
    }
    if (link.startsWith("//")) {
      return { kind: "none" };
    }
    if (link.startsWith("/") || /^https?:\/\//i.test(link)) {
      return { kind: "href", href: link };
    }
    // Plain ID stored in link by mistake: handle safely without fallback.
    if (!isSample && SAMPLE_LOOK_SET.has(link.toLowerCase())) return { kind: "none" };
    const cardById = allCards.find((c) => c.id.toLowerCase() === link.toLowerCase());
    if (!cardById) return { kind: "none" };
    return cardById.sold ? { kind: "href", href: cardById.href } : { kind: "quick_shop", card: cardById };
  }

  if (legacyId) {
    if (!isSample && SAMPLE_LOOK_SET.has(legacyId.toLowerCase())) return { kind: "none" };
    const card = allCards.find((c) => c.id.toLowerCase() === legacyId.toLowerCase());
    if (!card) return { kind: "none" };
    return card.sold ? { kind: "href", href: card.href } : { kind: "quick_shop", card: card };
  }

  return { kind: "none" };
}

export const LFB_ARRIVALS_MAX = 12;

/**
 * Normalizes the New Arrivals item count to 4, 8, or 12 (default 4).
 */
export function parseArrivalsCount(raw: unknown): 4 | 8 | 12 {
  const n = Number(typeof raw === "string" ? raw.trim() : raw);
  return n === 8 || n === 12 ? n : 4;
}

/**
 * Resolves the cards shown in New Arrivals.
 * - Empty picks: returns the newest items up to `count` (unchanged default).
 * - With picks: owner's live picks show first in their exact order (no duplicates,
 *   hidden/deleted skipped), then newest items not already picked fill any spaces
 *   left up to `count`.
 * - `overflowCount` reports how many live picks exceed `count`.
 */
export function resolveNewArrivalCards<T extends { id: string }>(
  allCards: readonly T[],
  rawIds: unknown,
  count: unknown
): { cards: T[]; isAutomatic: boolean; overflowCount: number } {
  const limit = parseArrivalsCount(count);
  const rawList: string[] = Array.isArray(rawIds)
    ? rawIds.filter((v): v is string => typeof v === "string")
    : typeof rawIds === "string"
      ? rawIds.split(",")
      : [];

  const byId = new Map(allCards.map((c) => [c.id.toLowerCase(), c]));
  const seen = new Set<string>();
  const picked: T[] = [];
  for (const entry of rawList) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    const match = byId.get(lower);
    if (!match) continue;
    seen.add(lower);
    picked.push(match);
    if (picked.length >= LFB_ARRIVALS_MAX) break;
  }

  if (picked.length === 0) {
    return { cards: allCards.slice(0, limit), isAutomatic: true, overflowCount: 0 };
  }

  const overflowCount = Math.max(0, picked.length - limit);
  const out: T[] = picked.slice(0, limit);
  if (out.length < limit) {
    for (const card of allCards) {
      if (seen.has(card.id.toLowerCase())) continue;
      seen.add(card.id.toLowerCase());
      out.push(card);
      if (out.length >= limit) break;
    }
  }
  return { cards: out, isAutomatic: false, overflowCount };
}

function parseTimestamp(value?: string): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Sorts stall items newest-first by `createdAt` descending, with a stable `id`
 * ascending tie-breaker when timestamps match or are missing. Pinned items do
 * not jump ahead.
 */
export function sortNewestFirst<T extends { id: string; createdAt?: string }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => {
    const ta = parseTimestamp(a.createdAt);
    const tb = parseTimestamp(b.createdAt);
    if (ta !== null && tb !== null && ta !== tb) return tb - ta;
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Returns the IDs currently shown in New Arrivals, using the same newest-first
 * order and count as the home section.
 */
export function getNewArrivalIds<T extends { id: string; createdAt?: string }>(
  items: readonly T[],
  count: unknown
): Set<string> {
  const limit = parseArrivalsCount(count);
  return new Set(sortNewestFirst(items).slice(0, limit).map((item) => item.id));
}

/**
 * Resolves the "View all" link for New Arrivals. Both legacy section anchors
 * (`#lfb-arrivals` and `/#lfb-arrivals`) and blank values open `/shop`; any
 * link the owner actually chose wins.
 */
export function resolveArrivalsViewAllHref(rawLink: unknown, shopHref: string): string {
  const trimmed = typeof rawLink === "string" ? rawLink.trim() : "";
  if (!trimmed || trimmed === "#lfb-arrivals" || trimmed === "/#lfb-arrivals") {
    return shopHref;
  }
  return trimmed;
}

/**
 * Builds the stall's `/shop` URL for live stalls or editor previews.
 */
export function buildStallShopHref(homeHref: string, isPreview: boolean): string {
  if (isPreview) {
    return `${homeHref}${homeHref.includes("?") ? "&" : "?"}pf=shop`;
  }
  return `${homeHref.replace(/\/$/, "")}/shop`;
}

/** The buyer's saved items page. */
export function buildLfbWishlistHref(homeHref: string, isPreview: boolean): string {
  if (isPreview) return `${homeHref}${homeHref.includes("?") ? "&" : "?"}pf=wishlist`;
  return `${homeHref.replace(/\/$/, "")}/wishlist`;
}

/**
 * Resolves the selectable sizes for a non-variant La Famous item page.
 * Live items only show real sizes (`item.sizes`, else `[item.size]` if set, else empty).
 * Sample demo items fall back to `["XS", "S", "M", "L", "XL"]`.
 */
export function resolveLfbItemSizes(
  item: { sizes?: readonly string[]; size?: string | null },
  isSample = false
): string[] {
  const list = Array.isArray(item.sizes) ? item.sizes.map((s) => s.trim()).filter(Boolean) : [];
  if (list.length > 0) return list;
  const single = typeof item.size === "string" ? item.size.trim() : "";
  if (single) return [single];
  return isSample ? ["XS", "S", "M", "L", "XL"] : [];
}

/** Formats the size/storage/shoe-size label for pickers and bag lines. */
export function formatLfbSizeMeta(size: string | null | undefined, sizeLabel?: string | null): string {
  const trimmed = typeof size === "string" ? size.trim() : "";
  if (!trimmed) return "";
  const label = typeof sizeLabel === "string" && sizeLabel.trim() ? sizeLabel.trim() : "Size";
  return `${label} ${trimmed}`;
}

/** Action button label on La Famous cards: options, size (2+), or quick shop. */
export function resolveLfbCardActionLabel(card: {
  sizes?: readonly string[];
  stallItem?: { variants?: readonly unknown[] };
}): "SELECT OPTIONS" | "SELECT A SIZE" | "QUICK SHOP" {
  if (card.stallItem?.variants?.length) return "SELECT OPTIONS";
  if (card.sizes && card.sizes.length > 1) return "SELECT A SIZE";
  return "QUICK SHOP";
}

/** Formats a card price, prefixing "From " when variants have different prices. */
export function formatLfbCardPrice(
  pricePounds: number,
  priceFrom: boolean | undefined,
  format: (pounds: number) => string
): string {
  const formatted = format(pricePounds);
  return priceFrom ? `From ${formatted}` : formatted;
}

/**
 * Builds a category-filtered `/shop?cat=...` URL (or plain `/shop` when empty)
 * for live stalls or editor previews.
 */
export function buildStallCategoryHref(
  homeHref: string,
  isPreview: boolean,
  category: string
): string {
  const shopHref = buildStallShopHref(homeHref, isPreview);
  const trimmed = category.trim();
  if (!trimmed) return shopHref;
  return `${shopHref}${shopHref.includes("?") ? "&" : "?"}cat=${encodeURIComponent(trimmed)}`;
}

/**
 * IDs from rows 1 and 2 that row 3 should skip on automatic fill.
 * Disabled rows are ignored so their items remain eligible for row 3.
 */
export function buildHype3ExcludeIds(
  hype1Enabled: boolean,
  hype1Cards: ReadonlyArray<{ id: string }>,
  hype2Enabled: boolean,
  hype2Cards: ReadonlyArray<{ id: string }>
): string[] {
  return [
    ...(hype1Enabled ? hype1Cards.map((c) => c.id) : []),
    ...(hype2Enabled ? hype2Cards.map((c) => c.id) : []),
  ];
}
