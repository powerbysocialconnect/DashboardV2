import type { HomepageSection } from "@/types/database";
import { isCommerceHref, isSiteModeSkippedSection } from "./siteMode";

export interface SiteFeatureItem {
  title: string;
  subtitle: string;
}

export interface SitePageContent {
  heroHeading: string;
  heroSubheading: string;
  heroButtonText: string;
  aboutHeading: string;
  aboutText: string;
  features: [SiteFeatureItem, SiteFeatureItem, SiteFeatureItem];
  contactHeading: string;
  contactEmail: string;
}

export interface SiteStarterStoreLike {
  name?: string | null;
  contact_email?: string | null;
  branding?: Record<string, unknown> | null;
}

const CHROME_SECTION_TYPES = new Set(["announcement_bar", "header", "footer"]);

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, "").trim().slice(0, maxLen);
}

export function getDefaultSitePageContent(
  store?: SiteStarterStoreLike | null
): SitePageContent {
  const storeName = cleanText(store?.name, 80) || "Our Studio";
  const contactEmail = cleanText(store?.contact_email, 160);

  return {
    heroHeading: storeName,
    heroSubheading: `Welcome to ${storeName}`,
    heroButtonText: "Get in touch",
    aboutHeading: "About us",
    aboutText: `${storeName} is a dedicated service and portfolio site. Tell visitors who you are, what you do, and how you can help.`,
    features: [
      {
        title: "Tailored service",
        subtitle: "Built around your goals with clear communication from day one.",
      },
      {
        title: "Reliable delivery",
        subtitle: "Consistent standards, transparent timelines, and careful attention to detail.",
      },
      {
        title: "Direct support",
        subtitle: "Reach our team directly whenever you have a question or request.",
      },
    ],
    contactHeading: "Get in touch",
    contactEmail,
  };
}

export function extractRawSiteContent(
  themeSettings: unknown
): Record<string, unknown> | null {
  if (!themeSettings || typeof themeSettings !== "object") return null;
  const rec = themeSettings as Record<string, unknown>;
  if (rec.siteContent && typeof rec.siteContent === "object" && !Array.isArray(rec.siteContent)) {
    return rec.siteContent as Record<string, unknown>;
  }
  const sections = rec.sections as Record<string, unknown> | undefined;
  if (
    sections &&
    typeof sections === "object" &&
    sections.site_content &&
    typeof sections.site_content === "object" &&
    !Array.isArray(sections.site_content)
  ) {
    return sections.site_content as Record<string, unknown>;
  }
  return null;
}

export function sanitizeSitePageContent(
  raw: Record<string, unknown> | null | undefined,
  store?: SiteStarterStoreLike | null
): SitePageContent {
  const defaults = getDefaultSitePageContent(store);
  if (!raw || typeof raw !== "object") return defaults;

  const rawFeatures = Array.isArray(raw.features) ? raw.features : [];
  const features = [0, 1, 2].map((idx) => {
    const candidate = rawFeatures[idx] as Record<string, unknown> | undefined;
    const fallback = defaults.features[idx];
    return {
      title: cleanText(candidate?.title, 80) || fallback.title,
      subtitle: cleanText(candidate?.subtitle, 220) || fallback.subtitle,
    };
  }) as [SiteFeatureItem, SiteFeatureItem, SiteFeatureItem];

  const emailCandidate = cleanText(raw.contactEmail, 160);
  const contactEmail =
    emailCandidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate)
      ? emailCandidate
      : defaults.contactEmail;

  return {
    heroHeading: cleanText(raw.heroHeading, 100) || defaults.heroHeading,
    heroSubheading: cleanText(raw.heroSubheading, 240) || defaults.heroSubheading,
    heroButtonText: cleanText(raw.heroButtonText, 40) || defaults.heroButtonText,
    aboutHeading: cleanText(raw.aboutHeading, 80) || defaults.aboutHeading,
    aboutText: cleanText(raw.aboutText, 1200) || defaults.aboutText,
    features,
    contactHeading: cleanText(raw.contactHeading, 80) || defaults.contactHeading,
    contactEmail,
  };
}

export function getSiteStarterLayout(
  store?: SiteStarterStoreLike | null,
  rawContent?: Record<string, unknown> | null
): HomepageSection[] {
  const content = sanitizeSitePageContent(rawContent, store);
  const ctaUrl = "#contact";

  return [
    {
      id: "site-hero",
      type: "hero",
      enabled: true,
      variant: "centered",
      heading: content.heroHeading,
      subheading: content.heroSubheading,
      button_text: content.heroButtonText,
      button_url: isCommerceHref(ctaUrl) ? "#contact" : ctaUrl,
    } as unknown as HomepageSection,
    {
      id: "site-about",
      type: "rich_text",
      enabled: true,
      heading: content.aboutHeading,
      content: content.aboutText,
    } as unknown as HomepageSection,
    {
      id: "site-features",
      type: "service_features",
      enabled: true,
      items: content.features.map((f) => ({
        title: f.title,
        subtitle: f.subtitle,
      })),
    } as unknown as HomepageSection,
    {
      id: "contact",
      type: "contact_form",
      enabled: true,
      form_heading: content.contactHeading,
      email: content.contactEmail || undefined,
    } as unknown as HomepageSection,
  ];
}

export function hasUsableBodySections(
  sections: Array<Record<string, any>> | null | undefined,
  isSiteMode: boolean
): boolean {
  if (!Array.isArray(sections) || sections.length === 0) return false;
  return sections.some((section) => {
    if (!section || section.enabled === false) return false;
    const type = typeof section.type === "string" ? section.type : "";
    if (!type || CHROME_SECTION_TYPES.has(type)) return false;
    if (isSiteMode && isSiteModeSkippedSection(type)) return false;
    return true;
  });
}
