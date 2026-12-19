/**
 * Reads what the seller sent for an item and turns it into products columns.
 * Plain logic with no database access, so the rules can be unit tested.
 */
import type { StallItemValidationInput } from "@/lib/stalls/plans";
import { isAllowedStallAssetUrl } from "@/lib/stalls/look";

export const STALL_ITEM_CONDITIONS = ["New", "Like new", "Very good", "Good", "Fair"] as const;
export const MAX_STALL_PRICE = 50_000;
const MAX_OPTIONS = 20;

/** Shown when someone tries to publish a digital item before files can be delivered. */
export const DIGITAL_NOT_READY =
  "Digital delivery opens with stall checkout. Save this item as a draft for now and publish it then.";

export interface StallItemInput {
  name: string;
  price: number;
  wasPrice: number | null;
  category: string | null;
  description: string;
  itemType: "physical" | "digital";
  condition: string;
  sizeLabel: string | null;
  oneOfOne: boolean;
  stock: number;
  acceptOffers: boolean;
  pinned: boolean;
  draft: boolean;
  photos: string[];
  sizes: string[];
  colours: string[];
  postagePrice: number;
  postageService: string | null;
}

export type StallItemParse = { ok: true; item: StallItemInput } | { ok: false; error: string };

const fail = (error: string): StallItemParse => ({ ok: false, error });
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** null when empty, NaN when it is not an amount of money. */
function money(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

function options(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((v) => text(v, 40)).filter(Boolean))].slice(0, MAX_OPTIONS);
}

function isSavedPhoto(url: string): boolean {
  return isAllowedStallAssetUrl(url);
}

export function parseStallItemInput(raw: unknown): StallItemParse {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const name = text(body.title ?? body.name, 140);
  if (name.length < 2) return fail("Enter a title for your item.");

  const price = money(body.price);
  if (price === null || Number.isNaN(price) || price <= 0) return fail("Enter a price above £0.");
  if (price > MAX_STALL_PRICE) return fail(`The highest price is £${MAX_STALL_PRICE.toLocaleString("en-GB")}.`);

  const was = money(body.compareAtPrice);
  const now = money(body.salePrice);
  if (Number.isNaN(was) || Number.isNaN(now)) return fail("Check the sale price. Use numbers only, such as 24.00.");
  // "Now" is what the buyer pays. Without it, "Was" is the old price above the normal price.
  const sellingPrice = now !== null && now > 0 ? now : price;
  const oldPrice = was !== null && was > 0 ? was : sellingPrice < price ? price : null;
  if (now !== null && now > 0 && now >= (oldPrice ?? price)) {
    return fail("The sale price must be lower than the old price.");
  }
  if (oldPrice !== null && oldPrice <= sellingPrice) {
    return fail("The old price must be higher than the price buyers pay now.");
  }

  const postage = money(body.postagePrice);
  if (Number.isNaN(postage)) return fail("Check the postage price. Use numbers only, such as 3.99.");

  const photos = Array.isArray(body.photos)
    ? [...new Set(body.photos.filter((u): u is string => typeof u === "string").map((u) => u.trim()).filter(Boolean))]
    : [];
  if (!photos.every(isSavedPhoto)) {
    return fail("A photo has not finished uploading. Remove it and add it again.");
  }

  const digital = body.itemType === "digital";
  const oneOfOne = body.oneOfOne === true;
  const quantity = Math.floor(Number(body.quantity ?? 1));
  if (!oneOfOne && (!Number.isFinite(quantity) || quantity < 0 || quantity > 9999)) {
    return fail("Enter how many you have, from 0 to 9,999.");
  }

  const condition = text(body.condition, 40);
  return {
    ok: true,
    item: {
      name,
      price: sellingPrice,
      wasPrice: oldPrice,
      category: text(body.category, 40) || null,
      description: text(body.description, 5000),
      itemType: digital ? "digital" : "physical",
      condition: (STALL_ITEM_CONDITIONS as readonly string[]).includes(condition) ? condition : "Very good",
      sizeLabel: text(body.size, 40) || null,
      oneOfOne,
      stock: oneOfOne ? (quantity === 0 ? 0 : 1) : quantity,
      acceptOffers: body.acceptOffers !== false,
      pinned: body.pinned === true,
      draft: body.status === "draft",
      photos,
      sizes: options(body.sizeOptions),
      colours: options(body.colourOptions),
      postagePrice: digital ? 0 : postage ?? 0,
      postageService: digital ? null : text(body.postageService, 80) || null,
    },
  };
}

/** What validateStallItemForPlan needs from the item itself. */
export function stallItemPlanFacts(
  item: StallItemInput
): Pick<StallItemValidationInput, "photoCount" | "itemType" | "hasSizeOrColourOptions" | "hasSalePrice" | "pinned"> {
  return {
    photoCount: item.photos.length,
    itemType: item.itemType,
    hasSizeOrColourOptions: item.sizes.length > 0 || item.colours.length > 0,
    hasSalePrice: item.wasPrice !== null,
    pinned: item.pinned,
  };
}

export function stallItemColumns(item: StallItemInput) {
  const digital = item.itemType === "digital";
  return {
    name: item.name,
    price: item.price,
    compare_at_price: item.wasPrice,
    sale_price: null,
    category: item.category,
    description: item.description,
    image_url: item.photos[0] ?? null,
    image_urls: item.photos,
    stock: item.stock,
    status: item.draft ? "draft" : "active",
    visibility: item.draft ? "hidden" : "visible",
    condition: digital ? null : item.condition,
    size_label: item.sizeLabel,
    sizes: item.sizes.length > 0 ? item.sizes : null,
    colors: item.colours.length > 0 ? item.colours : null,
    item_type: item.itemType,
    product_type: item.itemType,
    requires_shipping: !digital,
    one_of_one: item.oneOfOne,
    accept_offers: item.acceptOffers,
    pinned: item.pinned,
    postage_price: item.postagePrice,
    postage_service: item.postageService,
  };
}
