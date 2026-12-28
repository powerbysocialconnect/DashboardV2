/**
 * A theme's demo names its own sample brand ("beauty klub"). A new store takes the demo's words and
 * photos but never that name: those fields stay empty, so the theme shows the store's own name.
 */
const norm = (value: string) => value.normalize("NFKD").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();

/** True when the words name the demo brand. A file path or web address is not words. */
export function namesDemoBrand(words: string, brand: string): boolean {
  if (/^(\/|#|https?:)/i.test(words.trim())) return false;
  const name = norm(brand);
  return Boolean(name) && ` ${norm(words)} `.includes(` ${name} `);
}

/** The demo's section values without the fields that carry its brand name or its initials. */
export function withoutDemoBrand(
  sections: Record<string, Record<string, unknown>> | undefined,
  brand: string
): Record<string, Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(sections ?? {}).map(([id, values]) => {
      const named = Object.values(values).some((v) => typeof v === "string" && namesDemoBrand(v, brand));
      const kept = Object.entries(values).filter(
        ([key, v]) => !(typeof v === "string" && (namesDemoBrand(v, brand) || (named && /^monogram/.test(key))))
      );
      return [id, Object.fromEntries(kept)];
    })
  );
}
