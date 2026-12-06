function normaliseHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  const bareDomain = /^[\w-]+(\.[\w-]+)+(\/|$)/;
  const url = bareDomain.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function normalizeInspirationUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(normaliseHttpUrl).filter((url) => url !== null);
}

export function normalizeSocialLinks(value: unknown): { platform: string; url: string }[] {
  if (!value || typeof value !== "object") return [];
  const entries: unknown[] = Array.isArray(value)
    ? value
    : Object.entries(value).map(([platform, url]) => ({ platform, url }));

  return entries.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || !("url" in entry)) return [];
    const url = normaliseHttpUrl(entry.url);
    if (!url) return [];
    const platform = "platform" in entry && typeof entry.platform === "string" ? entry.platform.trim() : "";
    return [{ platform: platform || "Link", url }];
  });
}
