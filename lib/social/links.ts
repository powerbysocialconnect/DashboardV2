export const SOCIAL_PLATFORMS = ["instagram", "tiktok", "x", "facebook", "youtube"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  facebook: "Facebook",
  youtube: "YouTube",
};

const PROFILE_BASE: Record<SocialPlatform, string> = {
  instagram: "https://www.instagram.com/",
  tiktok: "https://www.tiktok.com/@",
  x: "https://x.com/",
  facebook: "https://www.facebook.com/",
  youtube: "https://www.youtube.com/@",
};

const PLATFORM_DOMAIN = /^(?:[a-z]+\.)?(?:instagram|tiktok|facebook|youtube|twitter|x)\.com$|^(?:youtu\.be|fb\.com|fb\.me)$/i;

function toWebUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** True for input like "instagram.com/name" or "www.shop.com" typed without a scheme. */
function looksLikeAddress(value: string): boolean {
  if (value.startsWith("@") || /\s/.test(value)) return false;
  const host = value.split(/[/?#]/)[0];
  if (!host.includes(".")) return false;
  return (
    value.includes("/") ||
    PLATFORM_DOMAIN.test(host) ||
    /^www\./i.test(host) ||
    /\.(com|net|org|co\.uk)$/i.test(host)
  );
}

/**
 * Turn what a merchant types (full link, address without https, or @handle)
 * into a safe absolute link. An empty url means "remove this link".
 */
export function normaliseSocialUrl(
  platform: SocialPlatform,
  input: string
): { ok: true; url: string } | { ok: false; error: string } {
  const value = input.trim();
  if (!value) return { ok: true, url: "" };

  const error = `${SOCIAL_LABELS[platform]}: enter a profile link or @username`;
  if (value.length > 300) return { ok: false, error };

  let candidate: string | null = null;
  if (/^https?:\/\//i.test(value)) candidate = value;
  else if (looksLikeAddress(value)) candidate = `https://${value}`;
  else if (/^@?[A-Za-z0-9._-]{1,60}$/.test(value) && /[A-Za-z0-9_]/.test(value)) {
    candidate = PROFILE_BASE[platform] + value.replace(/^@/, "");
  }

  const url = candidate ? toWebUrl(candidate) : null;
  return url ? { ok: true, url } : { ok: false, error };
}

/** Link target for a stored value, or null when it is not safe to render. */
export function safeSocialHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return toWebUrl(trimmed);
  return looksLikeAddress(trimmed) ? toWebUrl(`https://${trimmed}`) : null;
}

/** Renderable links in a fixed order. "twitter" is the older key for X. */
export function listSocialLinks(
  links: unknown
): Array<{ platform: SocialPlatform; label: string; href: string }> {
  const record = (links && typeof links === "object" ? links : {}) as Record<string, unknown>;
  return SOCIAL_PLATFORMS.flatMap((platform) => {
    const href =
      safeSocialHref(record[platform]) ??
      (platform === "x" ? safeSocialHref(record.twitter) : null);
    return href ? [{ platform, label: SOCIAL_LABELS[platform], href }] : [];
  });
}
