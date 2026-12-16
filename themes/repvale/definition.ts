/**
 * REPVALE: the gym wear shop theme (black and white), built on the shop kit.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/repvale";

const base = createShopKitTheme({
  code: "repvale",
  name: "REPVALE",
  draft: true,
  tokens: {
    background: "#ffffff",
    surface: "#eeeeee",
    text: "#111111",
    muted: "#555555",
    accent: "#111111",
    accentText: "#ffffff",
    border: "#c9c9c9",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "DM Sans",
    labelFont: "IBM Plex Mono",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "The studio drop is here",
    logoText: "REPVALE",
    heroPanels: [
      { image: `${IMG}/hero-left.webp`, eyebrow: "", heading: "", text: "", buttonLabel: "", buttonLink: "" },
      { image: `${IMG}/hero-right.webp`, eyebrow: "", heading: "", text: "", buttonLabel: "", buttonLink: "" },
    ],
    slider: { eyebrow: "", heading: "The studio edit", linkLabel: "View all" },
    collections: {
      eyebrow: "",
      heading: "What are you looking for?",
      tiles: [
        { image: `${IMG}/cat-leggings.webp`, title: "Leggings", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-tops.webp`, title: "Training tops", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-shorts.webp`, title: "Shorts", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-layers.webp`, title: "Layers", text: "", buttonLabel: "", link: "/collections/all" },
      ],
    },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Chest (cm), Waist (cm), Hips (cm)",
      rows: [
        { size: "XS", values: "84–89, 66–71, 89–94" },
        { size: "S", values: "90–95, 72–77, 95–100" },
        { size: "M", values: "96–101, 78–83, 101–106" },
        { size: "L", values: "102–108, 84–90, 107–113" },
        { size: "XL", values: "109–116, 91–98, 114–120" },
      ],
      fitHeading: "Fit",
      fitNotes: "Close, stretchy fit. Take your usual size, or size up for a looser feel.",
    },
    specs: { heading: "Fabric and care", rows: [{ label: "Care", value: "Wash cold with like colours. No softener.", category: "" }] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });

/** Fields a section has on top of the kit's. */
const EXTRA_FIELDS: Record<string, ThemeFieldDefinition[]> = {
  header: [
    link("pinterestLink", "Pinterest link (empty hides it)", ""),
    text("accountLabel", "Account link word", "My account"),
    link("accountLink", "Account link", "/orders"),
  ],
};

/** Sample headings: a live website shows the plain words until the owner changes them. */
const SAMPLE_HEADINGS: Record<string, Record<string, string>> = {
  product_slider: { heading: "New arrivals" },
  collection_grid: { heading: "Shop by category" },
};

/** Header button of the kit, not part of this design: left empty. */
const EMPTY_BY_DEFAULT: Record<string, string[]> = { header: ["ctaLabel", "ctaLink"] };

function adapt(section: ThemeSectionDefinition): ThemeSectionDefinition {
  const empty = EMPTY_BY_DEFAULT[section.id] ?? [];
  return {
    ...section,
    fields: [
      ...section.fields.map((f) => {
        const live = SAMPLE_HEADINGS[section.id]?.[f.key];
        if (live) return { ...f, isDemo: true, isSample: true, liveValue: live };
        return empty.includes(f.key) ? { ...f, defaultValue: "" } : f;
      }),
      ...(EXTRA_FIELDS[section.id] ?? []),
    ],
  };
}

export const theme: ThemeDefinition = { ...base, editableSections: base.editableSections.map(adapt) };
export const repvaleTheme = theme;
export default theme;
