import { z } from "zod"
import { getPath, setPath } from "./paths"
import { isEmptyRichText, plainTextLength, sanitizeRichText } from "./sanitize"
import type {
  ContentDoc,
  ContentSchema,
  ContentScope,
  Field,
  FieldIssue,
  ValidationContext,
  ValidationResult,
} from "./types"

export const MAX_CONTENT_BYTES = 64 * 1024 - 1

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Our own storage only: <origin>/storage/v1/object/public/products/stores/<storeId>/... */
export function isStoreImageUrl(url: string, ctx: ValidationContext): boolean {
  const origins = [ctx.storageOrigin];
  const previewExtra = process.env.PREVIEW_ALLOW_STORAGE_ORIGIN;
  if (
    previewExtra &&
    !ctx.storageOrigin.includes("lsfyeemzwegsakcosmxa")
  ) {
    origins.push(previewExtra);
  }
  for (const origin of origins) {
    const prefix = `${origin.replace(/\/+$/, "")}/storage/v1/object/public/products/stores/${ctx.storeId}/`;
    if (url.startsWith(prefix)) {
      const rest = url.slice(prefix.length);
      return rest.length > 0 && !rest.includes("..") && !/[\s<>"']/.test(rest) && /^[^?#]+(\?[^#]*)?$/.test(rest);
    }
  }
  return false;
}

export function isSafeHref(href: string): boolean {
  if (/[\s<>"'\\]/.test(href)) return false
  if (href.startsWith("/") && !href.startsWith("//")) return true
  return /^https:\/\/[^\s/]+/i.test(href) || /^mailto:[^\s@]+@[^\s@]+$/i.test(href)
}

const str = (max: number) => z.string().trim().max(max, `Keep this to ${max} characters or fewer.`)

function zodFor(field: Field, ctx: ValidationContext): z.ZodTypeAny {
  const image = z.string().trim().refine((v) => isStoreImageUrl(v, ctx), "Use an image uploaded to this store.")
  switch (field.type) {
    case "text":
      return str(field.max ?? 200)
    case "textarea":
      return str(field.max ?? 2000)
    case "richtext":
      return z
        .string()
        .transform((v) => sanitizeRichText(v).trim())
        .refine((v) => plainTextLength(v) <= (field.max ?? 4000), `Keep this to ${field.max ?? 4000} characters or fewer.`)
    case "checklist":
      return z.array(str(120).min(1)).max(field.max ?? 8, `At most ${field.max ?? 8} items.`)
    case "image":
      return image
    case "imageList":
      return z.array(image).max(field.max ?? 8, `At most ${field.max ?? 8} images.`)
    case "select":
      return z.enum(field.options.map((o) => o.value) as [string, ...string[]], { message: "Choose one of the options." })
    case "linkList":
      return z
        .array(
          z.object({
            label: str(40).min(1, "Add a label."),
            href: z.string().trim().max(500).refine(isSafeHref, "Use an https:// link, a mailto: link or a path starting with /."),
          }).strict()
        )
        .max(field.max ?? 8, `At most ${field.max ?? 8} links.`)
    case "table":
      return z
        .object({
          columns: z.array(str(30).min(1, "Name the column.")).min(1).max(8, "At most 8 columns."),
          rows: z.array(z.array(str(30))).max(30, "At most 30 rows."),
        })
        .strict()
        .refine((t) => t.rows.every((r) => r.length === t.columns.length), "Every row needs one cell per column.")
    case "swatchMap":
      return z
        .record(
          str(60).min(1),
          z.string().trim().refine((v) => HEX.test(v) || isStoreImageUrl(v, ctx), "Use a hex colour like #1A1A1A.")
        )
        .refine((m) => Object.keys(m).length <= 24, "At most 24 swatches.")
    case "productPicker":
      return z
        .object({
          mode: z.enum(["auto", "manual"]),
          ids: z.array(z.string().refine((v) => UUID.test(v), "Not a product id.")).max(field.maxItems, `At most ${field.maxItems} products.`),
        })
        .strict()
  }
}

/** A value that means "not set": empty string, empty list, empty rich text, empty table. Never stored. */
export function isEmptyValue(field: Field, value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === "string") return field.type === "richtext" ? isEmptyRichText(sanitizeRichText(value)) : value.trim() === ""
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === "object") {
    const v = value as Record<string, unknown>
    if (field.type === "table") return !Array.isArray(v.rows) || v.rows.length === 0
    if (field.type === "swatchMap") return Object.keys(v).length === 0
    if (field.type === "productPicker") return false
  }
  return false
}

/**
 * Validates a content document for a scope. Unknown keys are dropped, empty values are removed (missing key =
 * inherit), richtext is sanitised, images must be this store's own uploads. Run on EVERY save, server side.
 */
export function validateContent(schema: ContentSchema, scope: ContentScope, input: unknown, ctx: ValidationContext): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, issues: [{ key: "", message: "Content must be an object." }] }
  }
  const fields = scope === "global" ? schema.global : schema.product
  const issues: FieldIssue[] = []
  let out: ContentDoc = {}

  for (const field of fields) {
    const raw = getPath(input as ContentDoc, field.key)
    if (isEmptyValue(field, raw)) continue
    const parsed = zodFor(field, ctx).safeParse(raw)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({ key: field.key, message: issue.message })
      }
      continue
    }
    let value = parsed.data as unknown
    if (field.type === "richtext" && isEmptyRichText(value as string)) continue
    if (field.type === "checklist") value = (value as string[]).filter(Boolean)
    out = setPath(out, field.key, value)
  }

  if (issues.length) return { ok: false, issues }
  if (new TextEncoder().encode(JSON.stringify(out)).length > MAX_CONTENT_BYTES) {
    return { ok: false, issues: [{ key: "", message: "Content is too large (64 KB limit)." }] }
  }
  return { ok: true, content: out }
}
