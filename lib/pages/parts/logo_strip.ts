import { Award } from "lucide-react";
import type { PageSection } from "@/types/database";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import type { PartDef } from "./types";
import { cleanLook, cleanText } from "./look";

export const LOGO_STRIP_MIN = 2;
export const LOGO_STRIP_MAX = 8;
export const LOGO_STRIP_LAYOUTS = ["row", "scroll"] as const;
export type LogoStripLayout = (typeof LOGO_STRIP_LAYOUTS)[number];

export interface LogoStripItem {
  id: string;
  name: string;
  image_url: string;
  link: string;
}

function makeLogoItem(index: number): LogoStripItem {
  return {
    id: `logo_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    image_url: "",
    link: "",
  };
}

function cleanLogoItem(raw: unknown, index: number): LogoStripItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const rawImg = cleanText(r.image_url, 2000).trim();
  const image_url = /^(\/(?![\/\\])|https:\/\/)/i.test(rawImg) ? rawImg : "";
  const rawLink = cleanText(r.link, 2000).trim();
  const link = isSafeLinkUrl(rawLink) ? rawLink : "";
  const id = typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 60) : `logo_${index}`;
  return {
    id,
    name: cleanText(r.name, 80),
    image_url,
    link,
  };
}

export function readLogoStrip(raw: Record<string, unknown>) {
  const layout: LogoStripLayout = raw.logo_layout === "scroll" ? "scroll" : "row";
  const grayscale = Boolean(raw.logo_grayscale);
  const label = cleanText(raw.logo_label, 120);
  const list = Array.isArray(raw.logos)
    ? raw.logos
        .slice(0, LOGO_STRIP_MAX)
        .map((item, idx) => cleanLogoItem(item, idx))
        .filter((x): x is LogoStripItem => x !== null)
    : [];
  return { label, layout, grayscale, logos: list };
}

/** Logos that have either a picture or a text name. Only these render on the live store. */
export function filledLogoItems(logos: LogoStripItem[]): LogoStripItem[] {
  return logos.filter((l) => l.image_url.trim().length > 0 || l.name.trim().length > 0);
}

export const logoStripPart: PartDef = {
  kind: "logo_strip",
  name: "Logo strip",
  hint: "Show 2 to 8 partner, press or brand logos in a row.",
  icon: Award,
  sectionType: "logo_strip",
  defaults(id) {
    return {
      id,
      type: "logo_strip",
      logo_label: "",
      logo_layout: "row",
      logo_grayscale: false,
      logos: [makeLogoItem(1), makeLogoItem(2)],
    } as PageSection;
  },
  clean(raw) {
    const parsed = readLogoStrip(raw);
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : "",
      type: "logo_strip",
      logo_label: parsed.label,
      logo_layout: parsed.layout,
      logo_grayscale: parsed.grayscale,
      logos: parsed.logos,
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
