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
const isWebLink = (v: string) => /^https?:\/\//i.test(v);

/** Order for each button: the first Hero, Footer or saved link that is a real http(s) link. A live button without one is hidden; the editor preview keeps it. */
export function resolveSocialLinks({ hero, footer, saved, isPreview }: SocialLinkSources) {
  const pick = (key: "instagram" | "linkedin") => {
    const all = [clean(hero?.[key]), clean(footer?.[key]), clean(saved?.[key])];
    return all.find(isWebLink) ?? (isPreview ? all.find(Boolean) ?? "" : "");
  };
  return [
    { key: "instagram" as const, label: "Instagram", url: pick("instagram") },
    { key: "linkedin" as const, label: "LinkedIn", url: pick("linkedin") },
  ].filter((s) => isPreview || isWebLink(s.url));
}
