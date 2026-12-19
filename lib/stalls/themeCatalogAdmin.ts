/**
 * Admin editing of the stall theme catalogue (Admin > Stalls > Themes).
 *
 * The catalogue lives in code (DEFAULT_STALL_THEME_CATALOG); stall_theme_catalog holds optional admin
 * overrides of a PAID theme's price level (199 / 299 / 499) and whether Plus gets it free.
 * Rules enforced here, server side:
 * - starter themes are always free and Pro-only themes are never sold: neither can be edited;
 * - an override can only move a paid theme between price levels, never make a Pro-only theme sellable;
 * - every change writes one stall_theme_catalog_audit row, and is undone if that write fails.
 * The database client is passed in so the same code runs in the route and in the tests.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StallCurrency } from "./currencies";
import { getStallThemeStripePriceId, type StallThemeTierPrice } from "./stripePrices";
import {
  DEFAULT_STALL_THEME_CATALOG,
  mergeStallThemeCatalog,
  STALL_THEME_GBP_PENCE,
  type StallThemeCatalogRow,
  type StallThemeKind,
  type StallThemeOffer,
} from "./themeShop";

export const STALL_THEME_TIERS: readonly StallThemeTierPrice[] = ["199", "299", "499"];
const CURRENCIES: readonly StallCurrency[] = ["GBP", "USD", "EUR"];

export interface AdminThemeCurrencyPrice {
  currency: StallCurrency;
  /** GBP list price in pence; USD and EUR amounts live in Stripe, so only their status is shown. */
  minor: number | null;
  stripePriceConfigured: boolean | null;
}

export interface AdminThemeRow {
  code: string;
  name: string;
  kind: StallThemeKind;
  defaultKind: StallThemeKind;
  priceTier: StallThemeTierPrice | null;
  includedInPlus: boolean;
  /** Sold one-off to Basic stalls. */
  sellable: boolean;
  /** An admin may change its price level. */
  editable: boolean;
  overridden: boolean;
  lockedReason: string | null;
  prices: AdminThemeCurrencyPrice[];
}

const THEME_NAMES: Record<string, string> = { "static-fm": "Static FM" };

export function stallThemeDisplayName(code: string): string {
  if (THEME_NAMES[code]) return THEME_NAMES[code];
  return code
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function lockedReason(kind: StallThemeKind): string | null {
  if (kind === "starter") return "Starter themes are free for everyone.";
  if (kind === "pro_only") return "Pro-only theme: not sold one-off, not switchable on.";
  return null;
}

export function buildAdminThemeList(rows: readonly StallThemeCatalogRow[] | null | undefined): AdminThemeRow[] {
  const merged = mergeStallThemeCatalog(rows);
  const overriddenCodes = new Set((rows ?? []).map((r) => (r?.theme_code || "").toLowerCase().trim()));
  return Object.values(merged).map((offer: StallThemeOffer) => {
    const defaultKind = DEFAULT_STALL_THEME_CATALOG[offer.code]?.kind ?? offer.kind;
    const sellable = offer.kind === "paid" && offer.priceTier !== null;
    return {
      code: offer.code,
      name: stallThemeDisplayName(offer.code),
      kind: offer.kind,
      defaultKind,
      priceTier: offer.priceTier,
      includedInPlus: offer.includedInPlus,
      sellable,
      editable: offer.kind === "paid" && defaultKind === "paid",
      overridden: overriddenCodes.has(offer.code) && defaultKind === "paid",
      lockedReason: lockedReason(offer.kind),
      prices: CURRENCIES.map((currency) => ({
        currency,
        minor: sellable && currency === "GBP" && offer.priceTier ? STALL_THEME_GBP_PENCE[offer.priceTier] : null,
        stripePriceConfigured:
          sellable && offer.priceTier ? Boolean(getStallThemeStripePriceId(offer.priceTier, currency).priceId) : null,
      })),
    };
  });
}

export type ThemeUpdateInput = { reset: true } | { reset?: false; priceTier: StallThemeTierPrice; includedInPlus: boolean };

export function parseThemeUpdate(body: unknown): { ok: true; value: ThemeUpdateInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request body." };
  const b = body as Record<string, unknown>;
  if (b.reset === true) return { ok: true, value: { reset: true } };
  const tier = typeof b.priceTier === "string" ? b.priceTier : "";
  if (!(STALL_THEME_TIERS as readonly string[]).includes(tier)) {
    return { ok: false, error: "Price level must be 199, 299 or 499." };
  }
  if (typeof b.includedInPlus !== "boolean") {
    return { ok: false, error: "Say whether Plus gets this theme free." };
  }
  return { ok: true, value: { priceTier: tier as StallThemeTierPrice, includedInPlus: b.includedInPlus } };
}

export type ThemeUpdateResult =
  | { ok: true; theme: AdminThemeRow }
  | { ok: false; status: number; error: string };

const COLUMNS = "theme_code, price_tier, included_in_plus, pro_only";

export async function applyThemeCatalogUpdate(
  admin: SupabaseClient,
  adminUserId: string,
  rawCode: string,
  input: ThemeUpdateInput
): Promise<ThemeUpdateResult> {
  const code = (rawCode || "").toLowerCase().trim();
  const base = DEFAULT_STALL_THEME_CATALOG[code];
  if (!base) return { ok: false, status: 404, error: "Theme not found." };
  if (base.kind !== "paid") {
    return { ok: false, status: 409, error: lockedReason(base.kind) ?? "This theme cannot be changed." };
  }

  const { data: before, error: readErr } = await admin
    .from("stall_theme_catalog")
    .select(COLUMNS)
    .eq("theme_code", code)
    .maybeSingle();
  if (readErr) return { ok: false, status: 500, error: "Could not load the theme." };
  const previous = (before as StallThemeCatalogRow | null) ?? null;

  const next = "reset" in input && input.reset
    ? null
    : { theme_code: code, price_tier: (input as { priceTier: string }).priceTier, included_in_plus: (input as { includedInPlus: boolean }).includedInPlus, pro_only: false };

  const write = next
    ? await admin.from("stall_theme_catalog").upsert({ ...next, updated_at: new Date().toISOString() }, { onConflict: "theme_code" })
    : await admin.from("stall_theme_catalog").delete().eq("theme_code", code);
  if (write.error) return { ok: false, status: 500, error: "Could not save the theme." };

  const { error: auditErr } = await admin.from("stall_theme_catalog_audit").insert({
    theme_code: code,
    admin_id: adminUserId,
    action: next ? "update" : "reset",
    old_value: previous,
    new_value: next,
  });
  if (auditErr) {
    // No change without an audit entry: put the previous state back.
    if (previous) await admin.from("stall_theme_catalog").upsert(previous, { onConflict: "theme_code" });
    else await admin.from("stall_theme_catalog").delete().eq("theme_code", code);
    return { ok: false, status: 500, error: "Could not record the change, so it was not saved." };
  }

  const { data: after } = await admin.from("stall_theme_catalog").select(COLUMNS);
  const theme = buildAdminThemeList((after ?? []) as StallThemeCatalogRow[]).find((t) => t.code === code);
  return theme ? { ok: true, theme } : { ok: false, status: 500, error: "Could not reload the theme." };
}
