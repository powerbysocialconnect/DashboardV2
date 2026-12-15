export type SocialLinkSources = {
  /** Links typed in the Hero part (portrait buttons). */
  hero?: { instagram?: unknown; linkedin?: unknown };
  /** Links typed in the Footer part. */
  footer?: { instagram?: unknown; linkedin?: unknown };
  /** The website's saved social links. */
  saved?: Record<string, unknown> | null;
  /** Editor preview keeps empty buttons so the owner can see them; the live website hides them. */
  isPreview?: boolean;
};

const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Order for each button: Hero link, then Footer link, then the website's saved social links. A live button without an http(s) link is hidden. */
export function resolveSocialLinks({ hero, footer, saved, isPreview }: SocialLinkSources) {
  const pick = (key: "instagram" | "linkedin") => clean(hero?.[key]) || clean(footer?.[key]) || clean(saved?.[key]);
  return [
    { key: "instagram" as const, label: "Instagram", url: pick("instagram") },
    { key: "linkedin" as const, label: "LinkedIn", url: pick("linkedin") },
  ].filter((s) => isPreview || /^https?:/i.test(s.url));
}
