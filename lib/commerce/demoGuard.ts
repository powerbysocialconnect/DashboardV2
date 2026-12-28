/**
 * Server-side safeguards for seeded theme demo items (`is_demo = true`).
 *
 * Rules:
 * - Visitors see demo items normally on the storefront, but can NEVER pay for them
 *   or submit offers on them (enforced on the server in every payment/offer path).
 * - Demo items become normal sellable owner products (`is_demo = false`,
 *   `demo_seed_key = null`) as soon as the owner saves a change to anything
 *   buyers see or pay. Opening and saving without a change keeps the sample.
 *
 * Every write path uses the one rule below (`shouldClearDemoFlag`): the stall item
 * route, the product editor, spreadsheet imports, add-ons and custom page content.
 */

export const DEMO_ITEM_PURCHASE_ERROR = "This is a sample item. It cannot be bought right now.";
export const DEMO_ITEM_ERROR_CODE = "DEMO_ITEM_NOT_FOR_SALE";

export function hasDemoItem(rows: ReadonlyArray<{ is_demo?: boolean | null } | null | undefined>): boolean {
  return rows.some((row) => row?.is_demo === true);
}

/** Shown when a sample would become the owner's own product, but the plan is full. */
export const SAMPLE_CLAIM_QUOTA_MESSAGE =
  "Your plan is full, so this sample cannot become your own product yet. Delete a product or upgrade your plan, then try again.";

export const isQuotaError = (error: { message?: string | null } | null | undefined): boolean =>
  Boolean(error?.message?.includes("QUOTA_EXCEEDED"));

/**
 * Not product details: where the item shows, who saved it, and the sample flag itself.
 * `category` is only the label of `category_id`.
 */
const STATE_KEYS: ReadonlySet<string> = new Set([
  "id", "store_id", "status", "active", "visibility", "pinned", "category",
  "created_at", "updated_at", "updated_by", "is_demo", "demo_seed_key", "import_id",
]);

/** What an empty column means. The form sends the meaning, the seeded row may hold nothing. */
const MEANING_OF_EMPTY: Readonly<Record<string, unknown>> = {
  accept_offers: true,
  track_inventory: true,
  requires_shipping: true,
  inventory_policy: "deny",
  tax_class: "standard",
  product_type: "physical",
  item_type: "physical",
  item_preset: "custom",
};

/** 0 and "not set" are the same thing for these. */
const ZERO_IS_EMPTY: ReadonlySet<string> = new Set(["postage_price", "stock", "compare_at_price"]);
const NUMBER_KEYS: ReadonlySet<string> = new Set([
  "price", "sale_price", "compare_at_price", "stock", "postage_price", "weight", "low_stock_threshold", "cost",
]);

function normStr(value: unknown): string {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim();
}

/** The rich text editor wraps plain text in one paragraph. That alone is not an edit. */
function normText(value: unknown): string {
  const s = normStr(value);
  const inner = /^<p>([^<]*)<\/p>$/.exec(s)?.[1];
  if (inner === undefined) return s;
  return inner
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .trim();
}

function normImages(imageUrl: unknown, imageUrls: unknown): string[] {
  const list: string[] = [];
  if (Array.isArray(imageUrls)) {
    for (const u of imageUrls) {
      const s = normStr(u);
      if (s && !list.includes(s)) list.push(s);
    }
  }
  const single = normStr(imageUrl);
  if (single && !list.includes(single)) list.unshift(single);
  return list;
}

/** Same text for the same meaning: null, "", [], {} and false are all "nothing"; key order does not count. */
function canonical(value: unknown): unknown {
  if (value === null || value === undefined || value === false) return null;
  if (typeof value === "string") return normStr(value) || null;
  if (Array.isArray(value)) {
    const list = value.map(canonical);
    return list.length > 0 ? list : null;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => [k, canonical(v)] as const)
      .filter(([, v]) => v !== null)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return entries.length > 0 ? Object.fromEntries(entries) : null;
  }
  return value;
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

function normColumn(key: string, value: unknown): unknown {
  const empty = value === null || value === undefined || value === "";
  if (key in MEANING_OF_EMPTY && empty) return MEANING_OF_EMPTY[key];
  if (key === "description" || key === "care_notes") return normText(value);
  if (NUMBER_KEYS.has(key)) {
    if (empty) return null;
    const n = Math.round(Number(value) * 1000) / 1000;
    return n === 0 && ZERO_IS_EMPTY.has(key) ? null : n;
  }
  // Date and time fields in the form have no seconds.
  if (key.endsWith("_at") && !empty) return Math.floor(Date.parse(String(value)) / 60_000);
  return value;
}

/** Things saved outside the products row (options, tabs, categories, cost), as they were and as they will be. */
export interface DemoRelatedChange {
  before: unknown;
  after: unknown;
}

/**
 * True when a save changes the sample, so it becomes the owner's own product.
 * `existing` is the saved row, `next` the columns about to be written: every column in `next` is
 * compared, so a new column is covered by itself. `existing` must hold every column of `next`;
 * a missing one reads as empty.
 */
export function shouldClearDemoFlag(existing: object, next: object, related: readonly DemoRelatedChange[] = []): boolean {
  const was = existing as Record<string, unknown>;
  const will = next as Record<string, unknown>;
  for (const key of Object.keys(will)) {
    if (STATE_KEYS.has(key) || will[key] === undefined) continue;
    if (key === "image_url" || key === "image_urls") continue;
    // An empty web address means "keep the one it has".
    if (key === "handle" && !normStr(will[key])) continue;
    if (key === "category_id" && !was.category_id && will.category_id) {
      // The item only had the category's name. Filing it under that same category is not an edit.
      const label = normStr(was.category).toLowerCase();
      if (label && label === normStr(will.category).toLowerCase()) continue;
    }
    if (!sameValue(normColumn(key, was[key]), normColumn(key, will[key]))) return true;
  }
  if (will.image_url !== undefined || will.image_urls !== undefined) {
    const before = normImages(was.image_url, was.image_urls);
    const after = normImages(
      will.image_url !== undefined ? will.image_url : was.image_url,
      will.image_urls !== undefined ? will.image_urls : was.image_urls
    );
    if (JSON.stringify(before) !== JSON.stringify(after)) return true;
  }
  return related.some(({ before, after }) => !sameValue(before, after));
}

/** The columns that turn a sample into the owner's own product. */
export const CLAIMED_SAMPLE_COLUMNS = { is_demo: false, demo_seed_key: null } as const;

type UpdateClient = { from: (table: string) => any };

/**
 * For edits that do not write the products row (such as add-ons): makes the sample the owner's own.
 * Call it before the edit, so a full plan stops the edit. Does nothing for an owner's product.
 */
export async function claimSampleProduct(
  client: UpdateClient,
  productId: string
): Promise<{ error: string | null; quota: boolean }> {
  const { error } = await client.from("products").update(CLAIMED_SAMPLE_COLUMNS).eq("id", productId).eq("is_demo", true);
  if (!error) return { error: null, quota: false };
  const quota = isQuotaError(error);
  return { error: quota ? SAMPLE_CLAIM_QUOTA_MESSAGE : "Could not save this change. Please try again.", quota };
}
