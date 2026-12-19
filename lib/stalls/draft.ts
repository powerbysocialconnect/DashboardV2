/** Unfinished form copies kept in the seller's own browser (see components/stalls/useDraft.ts). */

export function serialiseDraft<T extends object>(value: T, base: T): string {
  return JSON.stringify({ value, base: JSON.stringify(base) });
}

/** The kept copy, or null when there is none or the saved version changed after it was made. */
export function parseDraft<T extends object>(raw: string | null, saved: T): T | null {
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as { value?: unknown; base?: unknown };
    if (kept.base !== JSON.stringify(saved)) return null;
    if (!kept.value || typeof kept.value !== "object" || Array.isArray(kept.value)) return null;
    return { ...saved, ...(kept.value as Partial<T>) };
  } catch {
    return null;
  }
}
