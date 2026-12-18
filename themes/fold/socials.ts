import { listSocialLinks, socialOrder, SOCIAL_LABELS, type SocialPlatform } from "@/lib/social/links";

export type SocialLinkSources = {
  /** Links typed in the Hero part (portrait buttons). */
  hero?: { instagram?: unknown; linkedin?: unknown };
  /** Links typed in the Footer part. */
  footer?: { instagram?: unknown; linkedin?: unknown };
  /** The website's saved social links. */
  saved?: Record<string, unknown> | null;
  /** Editor preview keeps empty Instagram and LinkedIn buttons so the owner can see them; the live website hides them. */
  isPreview?: boolean;
};

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isWebLink = (v: string) => /^https?:\/\//i.test(v);

/**
 * Bare platform homepages (like https://www.instagram.com/) are sample placeholders;
 * hide them on live sites unless a real profile path is set.
 */
export function isBarePlatformHomepage(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    const isSocialHost = host === "instagram.com" || host === "facebook.com" || host === "fb.com" || host === "x.com" || host === "twitter.com";
    return isSocialHost && (u.pathname === "/" || u.pathname === "") && !u.search;
  } catch {
    return false;
  }
}

export function validSocialUrl(value: unknown, isPreview?: boolean): string {
  const s = clean(value);
  if (!s) return "";
  if (isPreview) return s;
  if (!isWebLink(s) || isBarePlatformHomepage(s)) return "";
  return s;
}

/**
 * Every network the website has, in the owner's order. For Instagram and LinkedIn the first
 * real http(s) link wins: Hero, then Footer, then the saved list.
 */
export function resolveSocialLinks({ hero, footer, saved, isPreview }: SocialLinkSources) {
  const shared = new Map(listSocialLinks(saved).map((l) => [l.platform, l.href]));
  const pick = (key: "instagram" | "linkedin") => {
    const all = [clean(hero?.[key]), clean(footer?.[key]), clean(saved?.[key])];
    return all.find(isWebLink) ?? shared.get(key) ?? (isPreview ? all.find(Boolean) ?? "" : "");
  };
  return socialOrder(saved).flatMap((key: SocialPlatform) => {
    const sample = key === "instagram" || key === "linkedin";
    const url = sample ? pick(key) : shared.get(key) ?? "";
    return url || (sample && isPreview) ? [{ key, label: SOCIAL_LABELS[key], url }] : [];
  });
}
