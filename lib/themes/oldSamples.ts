/**
 * Websites saved before 28 Dec 2026 can hold the first sample words of a theme (invented reviews,
 * ratings, figures, clients). At render time those exact values become today's neutral sample.
 * Anything the owner changed stays exactly as saved.
 */
type Section = Record<string, any>;
export type OldSamples = Record<string, Record<string, string | string[] | Array<Record<string, string>>>>;

const clean = (v: unknown) => String(v ?? "").trim();

export function swapOldSamples(content: Record<string, Section>, demo: Record<string, Section>, old: OldSamples): void {
  for (const [id, keys] of Object.entries(old)) {
    const section = content[id];
    if (!section) continue;
    for (const [key, was] of Object.entries(keys)) {
      const now = demo[id]?.[key];
      if (typeof was === "string" || typeof was[0] === "string") {
        const olds = typeof was === "string" ? [was] : (was as string[]);
        if (olds.includes(clean(section[key]))) section[key] = now ?? "";
        continue;
      }
      if (!Array.isArray(section[key])) continue;
      const rows = was as Array<Record<string, string>>;
      section[key] = section[key].flatMap((item: Section) => {
        const at = item ? rows.findIndex((row) => Object.entries(row).every(([k, v]) => clean(item[k]) === v)) : -1;
        if (at < 0) return [item];
        const next = Array.isArray(now) ? now[at] : undefined;
        // Keep a row the owner had hidden hidden.
        return next ? [item.hidden ? { ...next, hidden: item.hidden } : next] : [];
      });
    }
  }
}
