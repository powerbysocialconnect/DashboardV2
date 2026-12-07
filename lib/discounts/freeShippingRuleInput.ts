/**
 * Server-side parsing of the free-shipping rule fields sent by the discount dialog.
 * Incomplete or invalid restrictions are rejected, never saved as "no restriction".
 */

export interface FreeShippingRuleColumns {
  free_shipping_countries: string[] | null;
  free_shipping_max_rate: number | null;
}

export type FreeShippingRuleInputResult =
  | { ok: true; columns: FreeShippingRuleColumns }
  | { ok: false; error: string };

const ISO2 = /^[A-Z]{2}$/;

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
}

export function parseFreeShippingRuleInput(body: unknown): FreeShippingRuleInputResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!b.free_shipping) return { ok: true, columns: { free_shipping_countries: null, free_shipping_max_rate: null } };

  let countries: string[] | null = null;
  const rawCountries = b.free_shipping_countries;
  if (!isBlank(rawCountries)) {
    if (!Array.isArray(rawCountries)) {
      return { ok: false, error: "Free shipping countries must be a list of country codes." };
    }
    if (rawCountries.length > 0) {
      const valid = Array.from(
        new Set(rawCountries.map((c) => String(c ?? "").trim().toUpperCase()).filter((c) => ISO2.test(c)))
      );
      if (valid.length === 0) {
        return { ok: false, error: "Choose at least one country for free shipping, or pick All countries." };
      }
      countries = valid;
    }
  }

  let cap: number | null = null;
  const rawCap = b.free_shipping_max_rate;
  if (!isBlank(rawCap)) {
    const n = typeof rawCap === "number" ? rawCap : typeof rawCap === "string" ? Number(rawCap.trim()) : NaN;
    if (!Number.isFinite(n) || n < 0) {
      return { ok: false, error: "Enter a maximum shipping rate of 0 or more, or untick the rate limit." };
    }
    cap = Math.round(n * 100) / 100;
  }

  return { ok: true, columns: { free_shipping_countries: countries, free_shipping_max_rate: cap } };
}
