import type { Destination, ShippingZone } from "./types";

export function normalizePostcode(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const RANGE_END = /^([A-Z]*)(\d+)$/;

/** UK-style postcodes end in an inward code (digit + 2 letters); ranges compare the outward part. */
function outwardPart(pc: string): string {
  return pc.length >= 5 && /\d[A-Z]{2}$/.test(pc) ? pc.slice(0, -3) : pc;
}

/**
 * Pattern forms:
 *   "SW1"        prefix (SW1A 1AA matches)
 *   "BT1-BT99"   outward-code range: same letters, number within [1, 99]
 *   "75001-75020" numeric range on the leading digits
 */
export function matchesPostcodePattern(postcode: string, pattern: string): boolean {
  const pc = normalizePostcode(postcode);
  if (!pc) return false;
  if (!pattern.includes("-")) {
    const prefix = normalizePostcode(pattern);
    return prefix.length > 0 && pc.startsWith(prefix);
  }

  const [a, b] = pattern.split("-").map(normalizePostcode);
  const ma = RANGE_END.exec(a);
  const mb = RANGE_END.exec(b);
  if (!ma || !mb || ma[1] !== mb[1]) return false;
  const letters = ma[1];
  const lo = Number(ma[2]);
  const hi = Number(mb[2]);

  if (letters) {
    const out = outwardPart(pc);
    const m = new RegExp(`^${letters}(\\d+)[A-Z]?$`).exec(out);
    if (!m) return false;
    const n = Number(m[1]);
    return n >= lo && n <= hi;
  }
  const digits = pc.slice(0, mb[2].length);
  if (!/^\d+$/.test(digits)) return false;
  const n = Number(digits);
  return n >= lo && n <= hi;
}

/**
 * Most specific zone wins: a postcode match beats a country zone, which beats "Rest of world" ("*");
 * then lowest position.
 */
export function matchZone(zones: ShippingZone[], dest: Destination): ShippingZone | null {
  const country = (dest.country || "").toUpperCase();
  if (!country) return null;
  const candidates = zones
    .map((z) => {
      const list = z.countries.map((c) => c.toUpperCase());
      const explicit = list.includes(country);
      if (!explicit && !list.includes("*")) return null;
      const patterns = z.postcode_patterns || [];
      if (patterns.length === 0) return { z, rank: explicit ? 1 : 0 };
      const hit = dest.postcode ? patterns.some((p) => matchesPostcodePattern(dest.postcode!, p)) : false;
      return hit ? { z, rank: 2 } : null;
    })
    .filter((x): x is { z: ShippingZone; rank: number } => x !== null)
    .sort((x, y) => y.rank - x.rank || x.z.position - y.z.position);
  return candidates[0]?.z ?? null;
}

/** Merchant input "SW1, bt1-bt99" → ["SW1", "BT1-BT99"], or an error for bad ranges. */
export function parsePostcodePatterns(
  input: string
): { ok: true; patterns: string[] } | { ok: false; error: string } {
  const patterns: string[] = [];
  for (const raw of input.split(/[,\n]/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.includes("-")) {
      const parts = trimmed.split("-").map(normalizePostcode);
      if (parts.length !== 2) return { ok: false, error: `"${trimmed}" is not a valid range` };
      const ma = RANGE_END.exec(parts[0]);
      const mb = RANGE_END.exec(parts[1]);
      if (!ma || !mb || ma[1] !== mb[1]) {
        return { ok: false, error: `"${trimmed}": both ends need the same letters, e.g. BT1-BT99` };
      }
      if (Number(ma[2]) > Number(mb[2])) return { ok: false, error: `"${trimmed}": the range is back to front` };
      patterns.push(`${parts[0]}-${parts[1]}`);
    } else {
      const p = normalizePostcode(trimmed);
      if (!p) return { ok: false, error: `"${trimmed}" is not a postcode` };
      patterns.push(p);
    }
  }
  return { ok: true, patterns: Array.from(new Set(patterns)) };
}
