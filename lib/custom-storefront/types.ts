// Per-store custom storefront content: the contract shared by the registry, validation, APIs and forms.
// A store opts in by having a schema in registry.ts. Adding a custom site = one new schema file.

export type FieldType =
  | "text"
  | "textarea"
  | "richtext"
  | "checklist"
  | "image"
  | "imageList"
  | "select"
  | "linkList"
  | "table"
  | "swatchMap"
  | "productPicker"

export interface FieldBase {
  /** Dotted path inside the content JSON, e.g. "header.nav" -> { header: { nav: [...] } }. */
  key: string
  type: FieldType
  label: string
  help?: string
  /** text/textarea/richtext: max characters (plain text length). linkList/checklist/imageList: max items. */
  max?: number
  /**
   * Product schema only: fields that share a group get one "Use store default" toggle.
   * Toggle ON = every key in the group is absent (inherits). OFF = values override for this product.
   */
  inheritGroup?: string
  /** Product schema only: show the store default in this slot while inheriting. Same key in the global schema. */
  inheritsFrom?: string
}

export interface SelectOption {
  value: string
  label: string
}

export type Field =
  | (FieldBase & { type: "text" | "textarea" | "richtext" | "checklist" | "image" | "imageList" | "linkList" | "table" })
  | (FieldBase & { type: "select"; options: SelectOption[] })
  | (FieldBase & { type: "swatchMap"; /** Name of the product option group whose values get a swatch (e.g. "Colour"). */ optionGroup: string })
  | (FieldBase & { type: "productPicker"; maxItems: number })

export interface ContentSchema {
  /** Stored in store_custom_content.schema_key. */
  key: string
  /** Shown in the dashboard, e.g. "Driptonia". */
  label: string
  global: Field[]
  product: Field[]
}

export interface LinkItem {
  label: string
  href: string
}

export interface TableValue {
  columns: string[]
  rows: string[][]
}

export interface ProductPickerValue {
  mode: "auto" | "manual"
  ids: string[]
}

export type FieldValue =
  | string
  | string[]
  | LinkItem[]
  | TableValue
  | Record<string, string>
  | ProductPickerValue

/** Nested JSON as stored in store_custom_content.content and products.custom_content. */
export type ContentDoc = Record<string, unknown>

export type ContentScope = "global" | "product"

/** Context validation needs to enforce store-bound rules (image origin). */
export interface ValidationContext {
  storeId: string
  /** e.g. https://xyz.supabase.co (no trailing slash). Images must live under /storage/v1/object/public/products/stores/{storeId}/. */
  storageOrigin: string
}

export interface FieldIssue {
  key: string
  message: string
}

export type ValidationResult =
  | { ok: true; content: ContentDoc }
  | { ok: false; issues: FieldIssue[] }

// ---- Resolved output of the headless API (storefronts never merge themselves) ----

export interface ResolvedProductCard {
  id: string
  name: string
  slug: string
  price: number
  compare_at_price: number | null
  image_url: string | null
  badge: "sale" | "new" | null
}

export interface ResolvedProductPage {
  badge: "sale" | "new" | null
  /** round((compare_at - price) / compare_at * 100), or null when not on sale. */
  discountPercent: number | null
  collectionLabel: string | null
  /** option value (e.g. "Charcoal") -> hex or image URL */
  swatches: Record<string, string>
  tabs: {
    details: { intro: string; bullets: string[] }
    materials: string
    sizeFit: string
    shippingReturns: string
  }
  sizeGuide: TableValue | null
  archiveBanner: string | null
  related: ResolvedProductCard[]
}
