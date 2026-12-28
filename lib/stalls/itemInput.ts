/**
 * Reads what the seller sent for an item and turns it into products columns.
 * Plain logic with no database access, so the rules can be unit tested.
 */
import type { StallItemValidationInput } from "@/lib/stalls/plans";
import { isAllowedStallAssetUrl } from "@/lib/stalls/look";
import { readStallItemFacts, readStallPreset, type StallItemFact, type StallItemPreset } from "@/lib/stalls/itemPresets";
import { VARIANT_LIMIT, variantKey } from "@/lib/commerce/variantMatrix";
import { photosOfValue, readStallPhotoSets, type StallPhotoSets } from "@/lib/stalls/variants";
import { isUuid } from "@/lib/products/handle";

export const STALL_ITEM_CONDITIONS = ["New", "Like new", "Very good", "Good", "Fair"] as const;
export const MAX_STALL_PRICE = 50_000;
const MAX_OPTIONS = 20;
/** Colour, Size and one more. */
export const MAX_VARIANT_OPTIONS = 3;

/** Shown when someone tries to publish a digital item before files can be delivered. */
export const DIGITAL_NOT_READY =
  "Digital delivery opens with stall checkout. Save this item as a draft for now and publish it then.";

export const CONDITION_NEEDED = "Choose the condition of your item.";

export interface StallItemInput {
  name: string;
  price: number;
  wasPrice: number | null;
  category: string | null;
  description: string;
  /** Undefined: leave saved care_notes alone. Null: clear it. */
  careNotes?: string | null;
  itemType: "physical" | "digital";
  condition: string;
  sizeLabel: string | null;
  oneOfOne: boolean;
  stock: number;
  acceptOffers: boolean;
  pinned: boolean;
  draft: boolean;
  photos: string[];
  /** Undefined: the form did not send them, so the saved lists stay. */
  sizes?: string[];
  colours?: string[];
  postagePrice: number;
  postageService: string | null;
  /** Undefined: the form did not send it, so the saved setting stays. */
  freePostage?: boolean;
  preset: StallItemPreset | null;
  facts: StallItemFact[];
  /** Undefined: leave the saved variants alone. Empty groups: the item has none any more. */
  variants?: StallVariantInput;
}

/** The arguments of the save_stall_item_variants function. */
export interface StallVariantInput {
  groups: Array<{ id: string | null; name: string; attribute_id: null; values: Array<{ value: string; attribute_value_id: null }> }>;
  variants: Array<{
    id: string | null;
    options: Record<string, string>;
    price: number | null;
    stock: number;
    image_url: string | null;
    active: true;
    is_default: boolean;
  }>;
  /** Saved on the item itself, in products.item_option_photos. */
  photoSets: StallPhotoSets | null;
}

export type StallItemParse = { ok: true; item: StallItemInput } | { ok: false; error: string };

const fail = (error: string): StallItemParse => ({ ok: false, error });
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** null when empty, NaN when it is not an amount of money. */
function money(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[£$€,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

function options(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((v) => text(v, 40)).filter(Boolean))].slice(0, MAX_OPTIONS);
}

/** Checks options and variants: every combination once, a real price, a stock, and a photo of this item. */
function parseVariants(raw: unknown, photos: string[]): { ok: true; value: StallVariantInput } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  const body = (raw && typeof raw === "object" ? raw : {}) as { groups?: unknown; variants?: unknown; photoSets?: unknown };
  const rawGroups = Array.isArray(body.groups) ? body.groups : [];
  const rawVariants = Array.isArray(body.variants) ? body.variants : [];
  if (rawGroups.length === 0) return { ok: true, value: { groups: [], variants: [], photoSets: null } };
  if (rawGroups.length > MAX_VARIANT_OPTIONS) return bad(`An item can have up to ${MAX_VARIANT_OPTIONS} options.`);

  const groups: StallVariantInput["groups"] = [];
  let combinations = 1;
  for (const g of rawGroups as Array<Record<string, unknown> | null>) {
    const name = text(g?.name, 40);
    if (!name) return bad("Give every option a name, such as Colour or Size.");
    if (name in {}) return bad(`"${name}" cannot be used as an option name. Choose another name.`);
    if (groups.some((x) => x.name.toLowerCase() === name.toLowerCase())) return bad(`Two options are called ${name}. Use different names.`);
    const values = (Array.isArray(g?.values) ? g.values : []).map((v) => text((v as { value?: unknown } | null)?.value, 40)).filter(Boolean);
    if (values.length === 0) return bad(`Add at least one choice to ${name}.`);
    if (new Set(values.map((v) => v.toLowerCase())).size !== values.length) return bad(`${name} has the same choice twice.`);
    combinations *= values.length;
    groups.push({
      id: typeof g?.id === "string" && isUuid(g.id) ? g.id : null,
      name,
      attribute_id: null,
      values: values.map((value) => ({ value, attribute_value_id: null })),
    });
  }
  if (combinations > VARIANT_LIMIT) return bad(`An item can have up to ${VARIANT_LIMIT} combinations. Remove some choices.`);
  if (rawVariants.length !== combinations) return bad("Some combinations are missing. Reload the page and try again.");

  const photoSets = readStallPhotoSets(
    body.photoSets,
    groups.map((g) => ({ name: g.name, values: g.values.map((v) => v.value) })),
    photos
  );
  const seen = new Set<string>();
  const variants: StallVariantInput["variants"] = [];
  for (const v of rawVariants as Array<Record<string, unknown> | null>) {
    const sent = (v?.options && typeof v.options === "object" ? v.options : {}) as Record<string, unknown>;
    const options: Record<string, string> = {};
    for (const g of groups) {
      const value = text(sent[g.name], 40);
      if (!g.values.some((x) => x.value === value)) return bad("One of the combinations does not match your options. Reload the page and try again.");
      options[g.name] = value;
    }
    const label = Object.values(options).join(" / ");
    const key = variantKey(options);
    if (seen.has(key)) return bad(`${label} is listed twice.`);
    seen.add(key);
    const price = money(v?.price);
    if (price !== null && (Number.isNaN(price) || price <= 0)) return bad(`Enter a price above 0 for ${label}, or leave it empty to use the item price.`);
    if (price !== null && price > MAX_STALL_PRICE) return bad(`The highest price is ${MAX_STALL_PRICE.toLocaleString("en-GB")}.`);
    const stock = v?.stock === null || v?.stock === undefined || v.stock === "" ? NaN : Number(v.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > 9999) return bad(`Enter how many ${label} you have, from 0 to 9,999.`);
    // The cart and the order show the first photo of the colour.
    const image = (photoSets && photosOfValue(photoSets, options[photoSets.option])?.[0]) ?? text(v?.image_url, 2000);
    variants.push({
      id: typeof v?.id === "string" && isUuid(v.id) ? v.id : null,
      options,
      price,
      stock,
      // A photo that was removed from the item cannot stay on a variant.
      image_url: image && photos.includes(image) ? image : null,
      active: true,
      is_default: variants.length === 0,
    });
  }
  return { ok: true, value: { groups, variants, photoSets } };
}

function isSavedPhoto(url: string): boolean {
  return isAllowedStallAssetUrl(url);
}

/**
 * `savedCondition`: the condition the item already has. Seeded items can have one that is not in the
 * list, such as "New in"; saving the item unchanged keeps it. "" is for a sample that never had one:
 * the caller then asks for it once the sample is edited (CONDITION_NEEDED).
 */
export function parseStallItemInput(raw: unknown, savedCondition?: string | null): StallItemParse {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const name = text(body.title ?? body.name, 140);
  if (name.length < 2) return fail("Enter a title for your item.");

  const price = money(body.price);
  if (price === null || Number.isNaN(price) || price <= 0) return fail("Enter a price above 0.");
  if (price > MAX_STALL_PRICE) return fail(`The highest price is ${MAX_STALL_PRICE.toLocaleString("en-GB")}.`);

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
  let variants: StallVariantInput | undefined;
  if (digital) variants = { groups: [], variants: [], photoSets: null };
  else if (body.variants !== undefined && body.variants !== null) {
    const checked = parseVariants(body.variants, photos);
    if (!checked.ok) return fail(checked.error);
    variants = checked.value;
  }
  const hasVariants = Boolean(variants && variants.variants.length > 0);
  const oneOfOne = !hasVariants && body.oneOfOne === true;
  const quantity = Math.floor(Number(body.quantity ?? 1));
  if (!oneOfOne && !hasVariants && (!Number.isFinite(quantity) || quantity < 0 || quantity > 9999)) {
    return fail("Enter how many you have, from 0 to 9,999.");
  }

  const condition = text(body.condition, 40);
  if (!digital && body.condition === "" && savedCondition !== "" && body.status !== "draft") return fail(CONDITION_NEEDED);
  return {
    ok: true,
    item: {
      name,
      price: sellingPrice,
      wasPrice: oldPrice,
      category: text(body.category, 40) || null,
      description: text(body.description, 5000),
      ...(digital
        ? { careNotes: null }
        : body.careNotes !== undefined
          ? { careNotes: text(body.careNotes, 2000) || null }
          : {}),
      itemType: digital ? "digital" : "physical",
      condition: (STALL_ITEM_CONDITIONS as readonly string[]).includes(condition) || (condition && condition === savedCondition?.trim()) ? condition : body.condition === "" ? "" : "Very good",
      sizeLabel: text(body.size, 40) || null,
      oneOfOne,
      stock: hasVariants
        ? (variants?.variants ?? []).reduce((sum, v) => sum + v.stock, 0)
        : oneOfOne
        ? quantity === 0 ? 0 : 1
        : quantity,
      acceptOffers: body.acceptOffers !== false,
      pinned: body.pinned === true,
      draft: body.status === "draft",
      photos,
      // Variants replace the old lists, which had no stock of their own.
      ...(variants || body.sizeOptions !== undefined ? { sizes: hasVariants ? [] : options(body.sizeOptions) } : {}),
      ...(variants || body.colourOptions !== undefined ? { colours: hasVariants ? [] : options(body.colourOptions) } : {}),
      postagePrice: digital ? 0 : postage ?? 0,
      postageService: digital ? null : text(body.postageService, 80) || null,
      ...(digital ? { freePostage: false } : typeof body.freePostage === "boolean" ? { freePostage: body.freePostage } : {}),
      preset: readStallPreset(body.preset),
      facts: digital ? [] : readStallItemFacts(body.facts),
      ...(variants ? { variants } : {}),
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
    hasSizeOrColourOptions: Boolean(item.sizes?.length || item.colours?.length) || Boolean(item.variants?.variants.length),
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
    ...(item.careNotes !== undefined ? { care_notes: item.careNotes } : {}),
    image_url: item.photos[0] ?? null,
    image_urls: item.photos,
    stock: item.stock,
    status: item.draft ? "draft" : "active",
    visibility: item.draft ? "hidden" : "visible",
    condition: digital ? null : item.condition || null,
    size_label: item.sizeLabel,
    ...(item.sizes ? { sizes: item.sizes.length > 0 ? item.sizes : null } : {}),
    ...(item.colours ? { colors: item.colours.length > 0 ? item.colours : null } : {}),
    item_type: item.itemType,
    product_type: item.itemType,
    requires_shipping: !digital,
    one_of_one: item.oneOfOne,
    accept_offers: item.acceptOffers,
    pinned: item.pinned,
    postage_price: item.postagePrice,
    postage_service: item.postageService,
    ...(item.freePostage !== undefined ? { free_postage: item.freePostage } : {}),
    item_preset: item.preset,
    item_facts: item.facts,
    ...(item.variants ? { item_option_photos: item.variants.photoSets ?? {} } : {}),
  };
}
