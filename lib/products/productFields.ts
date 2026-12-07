/**
 * Product fields v2: validation, defaults and DB mapping shared by the Add and
 * Edit product forms. Pure (no Supabase / React), so it runs in tests.
 */
import { z } from "zod";
import { normalizeHandleInput } from "./handle";

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const PRODUCT_VISIBILITIES = ["visible", "catalog_hidden", "hidden"] as const;
export const PRODUCT_TYPES = ["physical", "digital"] as const;
export const TAX_CLASSES = ["standard", "reduced", "zero", "exempt"] as const;
export const INVENTORY_POLICIES = ["deny", "continue"] as const;

/** Labels for the dashboard (sentence case). */
export const PRODUCT_FIELD_LABELS = {
  status: { draft: "Draft", active: "Active", archived: "Archived" },
  visibility: {
    visible: "Visible everywhere",
    catalog_hidden: "Hidden from shop pages (direct link only)",
    hidden: "Hidden",
  },
  product_type: { physical: "Physical product", digital: "Digital product" },
  tax_class: { standard: "Standard rate", reduced: "Reduced rate", zero: "Zero rate", exempt: "Exempt" },
  inventory_policy: { deny: "Stop selling when out of stock", continue: "Keep selling when out of stock (backorders)" },
} as const;

/** GS1 check digit for GTIN-8/12/13/14 (EAN, UPC). */
export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v == null ? null : v.trim() === "" ? null : v.trim()));

const optionalMoney = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v, ctx) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a number" });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  })
  .refine((v) => v === null || v >= 0, "Must be 0 or more");

const optionalDateTime = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v, ctx) => {
    if (v === null || v === undefined || v.trim() === "") return null;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid date and time" });
      return z.NEVER;
    }
    return new Date(t).toISOString();
  });

export const productFieldsSchema = z
  .object({
    price: z.coerce.number().min(0),
    status: z.enum(PRODUCT_STATUSES),
    visibility: z.enum(PRODUCT_VISIBILITIES),
    product_type: z.enum(PRODUCT_TYPES),
    handle: z
      .string()
      .max(140)
      .optional()
      .nullable()
      .transform((v, ctx) => {
        if (v == null || v.trim() === "") return null; // generated from the name on save
        const h = normalizeHandleInput(v);
        if (!h) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Use letters and numbers, e.g. petal-milk-serum" });
          return z.NEVER;
        }
        return h;
      }),
    sale_price: optionalMoney,
    sale_starts_at: optionalDateTime,
    sale_ends_at: optionalDateTime,
    cost_per_item: optionalMoney,
    tax_class: z.enum(TAX_CLASSES),
    sku: optionalText(100),
    barcode: optionalText(14).refine((v) => v === null || isValidGtin(v), "Not a valid GTIN / EAN / UPC (check the last digit)"),
    track_inventory: z.boolean(),
    inventory_policy: z.enum(INVENTORY_POLICIES),
    low_stock_threshold: z
      .union([z.number(), z.string(), z.null(), z.undefined()])
      .transform((v) => (v === null || v === undefined || v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Whole number, 0 or more"),
    brand: optionalText(100),
    tags: z
      .array(z.string())
      .default([])
      .transform((tags) => {
        const seen = new Set<string>();
        const out: string[] = [];
        for (const raw of tags) {
          const t = raw.trim().slice(0, 50);
          if (!t || seen.has(t.toLowerCase())) continue;
          seen.add(t.toLowerCase());
          out.push(t);
        }
        return out.slice(0, 50);
      }),
    meta_title: optionalText(120),
    meta_description: optionalText(320),
  })
  .superRefine((v, ctx) => {
    if (v.sale_price !== null && v.sale_price >= v.price) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sale_price"], message: "Sale price must be lower than the price" });
    }
    if ((v.sale_starts_at || v.sale_ends_at) && v.sale_price === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sale_price"], message: "Add a sale price for the schedule" });
    }
    if (v.sale_starts_at && v.sale_ends_at && Date.parse(v.sale_ends_at) <= Date.parse(v.sale_starts_at)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sale_ends_at"], message: "The sale must end after it starts" });
    }
  });

export type ProductFieldsInput = z.input<typeof productFieldsSchema>;
export type ProductFields = z.output<typeof productFieldsSchema>;

export const PRODUCT_FIELD_DEFAULTS = {
  status: "active",
  visibility: "visible",
  product_type: "physical",
  handle: "",
  sale_price: null,
  sale_starts_at: "",
  sale_ends_at: "",
  cost_per_item: null,
  tax_class: "standard",
  sku: "",
  barcode: "",
  track_inventory: true,
  inventory_policy: "deny",
  low_stock_threshold: null,
  brand: "",
  tags: [],
  meta_title: "",
  meta_description: "",
} satisfies Omit<ProductFieldsInput, "price">;

/** Columns for products insert/update. `cost_per_item` is saved separately (owner-only table). */
export function toProductColumns(v: ProductFields) {
  return {
    status: v.status,
    active: v.status === "active",
    visibility: v.visibility,
    product_type: v.product_type,
    requires_shipping: v.product_type === "digital" ? false : true,
    ...(v.handle ? { handle: v.handle } : {}),
    sale_price: v.sale_price,
    sale_starts_at: v.sale_price === null ? null : v.sale_starts_at,
    sale_ends_at: v.sale_price === null ? null : v.sale_ends_at,
    tax_class: v.tax_class,
    sku: v.sku,
    barcode: v.barcode,
    track_inventory: v.track_inventory,
    inventory_policy: v.inventory_policy,
    low_stock_threshold: v.low_stock_threshold,
    brand: v.brand,
    tags: v.tags,
    meta_title: v.meta_title,
    meta_description: v.meta_description,
  };
}

/** Form values from a loaded product row (+ its cost). */
export function fromProductRow(row: Record<string, any>, cost: number | null = null): ProductFieldsInput {
  // <input type="datetime-local"> wants local wall time; the DB stores UTC.
  const toLocal = (iso: string | null | undefined) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return {
    price: Number(row.price ?? 0),
    status: (PRODUCT_STATUSES as readonly string[]).includes(row.status) ? row.status : row.active === false ? "draft" : "active",
    visibility: (PRODUCT_VISIBILITIES as readonly string[]).includes(row.visibility) ? row.visibility : "visible",
    product_type: row.product_type === "digital" ? "digital" : "physical",
    handle: row.handle ?? "",
    sale_price: row.sale_price ?? null,
    sale_starts_at: toLocal(row.sale_starts_at),
    sale_ends_at: toLocal(row.sale_ends_at),
    cost_per_item: cost,
    tax_class: (TAX_CLASSES as readonly string[]).includes(row.tax_class) ? row.tax_class : "standard",
    sku: row.sku ?? "",
    barcode: row.barcode ?? "",
    track_inventory: row.track_inventory !== false,
    inventory_policy: row.inventory_policy === "continue" ? "continue" : "deny",
    low_stock_threshold: row.low_stock_threshold ?? null,
    brand: row.brand ?? "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    meta_title: row.meta_title ?? "",
    meta_description: row.meta_description ?? "",
  };
}

export function marginPercent(price: number, cost: number | null | undefined): number | null {
  if (cost === null || cost === undefined || !(price > 0)) return null;
  return Math.round(((price - cost) / price) * 1000) / 10;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export const SEO_TITLE_MAX = 60;
export const SEO_DESCRIPTION_MAX = 160;

/** What a search result would roughly show. */
export function buildSeoSnippet(input: {
  name: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  description?: string | null;
  storeOrigin: string;
  handle?: string | null;
  productId?: string;
}) {
  const title = (input.metaTitle || "").trim() || input.name.trim();
  const rawDescription = (input.metaDescription || "").trim() || stripHtml(input.description || "");
  const segment = input.handle || input.productId || "";
  return {
    title: clip(title, 70),
    url: `${input.storeOrigin.replace(/\/+$/, "")}/product/${segment}`,
    description: clip(rawDescription, SEO_DESCRIPTION_MAX),
    titleTooLong: title.length > SEO_TITLE_MAX,
    descriptionTooLong: rawDescription.length > SEO_DESCRIPTION_MAX,
  };
}
