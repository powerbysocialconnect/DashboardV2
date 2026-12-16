import { PUBLIC_STORE_SELECT } from "./publicStoreFields";

const PUBLIC_FIELDS = PUBLIC_STORE_SELECT.split(",").map((field) => field.trim());

/**
 * Keep only the public store fields, so a fallback store object sent to the browser
 * never carries owner, plan, billing or password-version data. Currency defaults to GBP.
 */
export function publicStoreFields(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of PUBLIC_FIELDS) {
    if (field in row) out[field] = row[field];
  }
  out.currency = typeof row.currency === "string" && row.currency ? row.currency : "GBP";
  return out;
}

/** Logs a theme-config read failure on a storefront page, without customer or order details. */
export function logShellReadFallback(page: string, error: unknown): void {
  const code = (error as { code?: unknown } | null)?.code;
  console.error(`[storefront] ${page}: theme config read failed, using default design`, { code: typeof code === "string" ? code : "unknown" });
}
