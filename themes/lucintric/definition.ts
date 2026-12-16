/**
 * Lucintric: the activewear shop theme (white, ink, serif display), built on the shop kit.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/lucintric";

const base = createShopKitTheme({
  code: "lucintric",
  name: "Lucintric",
  // Preview only until the founder releases it.
  draft: true,
  tokens: {
    background: "#ffffff",
    surface: "#faf9f7",
    text: "#0d0d0d",
    muted: "#525252",
    accent: "#0d0d0d",
    accentText: "#ffffff",
    border: "#e5e5e5",
    headingFont: "Instrument Serif",
    bodyFont: "Inter",
    labelFont: "Inter",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "LUCINTRIC",
    heroPanels: [],
    slider: { eyebrow: "", heading: "Shop the Range", linkLabel: "View all" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Bust, Waist, Hips",
      rows: [
        { size: "XXS", values: "74–78, 56–60, 82–86" },
        { size: "XS", values: "79–83, 61–65, 87–91" },
        { size: "S", values: "84–88, 66–70, 92–96" },
        { size: "M", values: "89–93, 71–75, 97–101" },
        { size: "L", values: "94–99, 76–81, 102–107" },
        { size: "XL", values: "100–106, 82–88, 108–114" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "Close fit. Between sizes? Compare your measurements with the size guide.",
    },
    specs: { heading: "Fabric & care", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });

/** Sample words or facts: a live shop shows `liveValue` (nothing by default) until the owner changes them. */
const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});
/** Generic sample content a live shop shows too (photos, descriptions, size table). */
const shown = (field: ThemeFieldDefinition): ThemeFieldDefinition => {
  const { isDemo: _demo, liveValue: _live, ...rest } = field;
  return { ...rest, isSample: true };
};

const FOCUS = [
  { label: "Centre", value: "center" },
  { label: "Top", value: "center top" },
  { label: "Near the top", value: "center 30%" },
  { label: "Bottom", value: "center bottom" },
  { label: "Left", value: "left center" },
  { label: "Right", value: "80% top" },
];
const focus = (key: string, label: string, defaultValue = "center"): ThemeFieldDefinition => ({ key, label, type: "select", defaultValue, options: FOCUS });

const section = (
  id: string,
  label: string,
  description: string,
  fields: ThemeFieldDefinition[],
  extra: Partial<ThemeSectionDefinition> = {}
): ThemeSectionDefinition => ({
  id,
  type: id,
  label,
  description,
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields,
  ...extra,
});

const block = { supportsToggle: true, reorderable: true };

const announcement = section(
  "announcement_bar",
  "Announcement bar",
  "Short messages above the header, on every page and on the bag",
  [
    sample(text("message", "First message", "International Shipping Available"), "Explore the collection"),
    text("secondMessage", "Second message (hidden on phones)", ""),
    text("linkLabel", "Link words", ""),
    link("linkUrl", "Link (empty hides it)", ""),
  ],
  { supportsToggle: true }
);

const hero = section(
  "lucintric_hero",
  "Hero",
  "Large photo with a headline and one button",
  [
    shown(image("image", "Photo", `${IMG}/hero.webp`)),
    image("mobileImage", "Phone photo (optional)"),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two women in activewear standing against a concrete wall")),
    focus("focus", "Keep in view on a computer", "center top"),
    focus("mobileFocus", "Keep in view on a phone", "80% top"),
    sample(area("heading", "Headline", "Made to move."), "New collection"),
    sample(text("text", "Line under the headline", "Studio essentials for the way you train.")),
    sample(text("buttonLabel", "Button words", "Shop now"), "Shop all"),
    link("link", "Button link", "/collections/all"),
  ],
  block
);

const story = section(
  "brand_story",
  "Photo and story",
  "A framed photo beside a short story and a link",
  [
    shown(image("image", "Photo", `${IMG}/editorial.webp`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two women in studio layers walking down a stone hall")),
    focus("focus", "Keep in view", "center top"),
    sample(text("heading", "Heading", "Activewear redefined"), "About us"),
    sample(area("text", "Words", "Clean lines, considered fits and soft fabrics you’ll reach for from the first set to the last stretch.")),
    sample(text("linkLabel", "Button words", "About Lucintric"), "About us"),
    link("link", "Button link", "/about"),
  ],
  block
);

const linkRows = [
  { label: "Home", link: "/" },
  { label: "About", link: "/about" },
  { label: "Shop", link: "/collections/all" },
  { label: "Contact", link: "/contact" },
];

const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  {
    key: "quickLinks",
    label: "Quick links",
    type: "repeater",
    maxItems: 8,
    itemFields: [{ ...text("label", "Link word", ""), isSample: true }, link("link", "Link", "")],
    isSample: true,
    defaultValue: linkRows,
  },
  { key: "showPayments", label: "Show payment badges (once payments are connected)", type: "boolean", defaultValue: true },
  shown(text("paymentBadges", "Payment badges, separated by commas", "VISA, Mastercard, Apple Pay")),
];

/** The kit's sections this design keeps, with its own words. */
function adapt(s: ThemeSectionDefinition): ThemeSectionDefinition[] {
  if (s.id === "announcement_bar") return [announcement];
  if (s.id === "split_hero") return [hero];
  if (s.id === "collection_grid") return [story];
  if (s.id === "newsletter" || s.id === "product_specs") return [];

  const fields = s.fields
    .filter((f) => s.id !== "header" || !["ctaLabel", "ctaLink", "iconStyle"].includes(f.key))
    .filter((f) => s.id !== "footer" || !["style", "linksHeading", "followHeading", "contactHeading", "email", "phone"].includes(f.key))
    .filter((f) => s.id !== "product_slider" || f.key !== "eyebrow")
    .map((f): ThemeFieldDefinition => {
      if (s.id === "header" && f.key === "menuPanels")
        return {
          ...shown(f),
          // A live shop keeps the sample photo; its caption is a campaign name.
          itemFields: (f.itemFields ?? []).map((item) =>
            item.key === "linkLabel" ? { ...item, isDemo: true, isSample: true, liveValue: "View all" } : item.key === "imageAlt" ? { ...item, isSample: true } : item
          ),
          isDemo: true,
          defaultValue: [
            {
              menu: "Shop",
              image: `${IMG}/menu-studio.webp`,
              imageAlt: "Model stretching in a studio top",
              heading: "",
              text: "",
              linkLabel: "The Studio Collection",
              link: "/collections/all",
            },
          ],
        };
      if (s.id === "header" && f.key === "bagLabel") return { ...f, defaultValue: "Bag" };
      if (s.id === "product_slider" && f.key === "heading") return sample(f, "Latest products");
      if (s.id === "product_slider" && f.key === "limit") return { ...f, defaultValue: 5 };
      if (s.id === "footer" && f.key === "brandName") return { ...f, defaultValue: "" };
      if (s.id === "footer" && f.key === "brandDescription")
        return sample({ ...f, defaultValue: "Functional activewear with a studio point of view." });
      if (s.id === "footer" && f.key === "linksHeading") return { ...f, defaultValue: "Quick links" };
      if (s.id === "footer" && f.key === "address") return sample({ ...f, defaultValue: "London, UK" });
      if (s.type === "size_guide" && (f.key === "columns" || f.key === "rows" || f.key === "fitNotes"))
        return shown({ ...f, label: `${f.label} (sample, replace with your own)` });
      if (s.type === "size_guide" && f.key === "title") return { ...f, defaultValue: "Size guide" };
      if (s.type === "product_page" && f.key === "addToCartLabel") return { ...f, defaultValue: "Add to cart" };
      return f;
    });

  const extra = s.id === "footer" ? [shown(text("linksHeading", "Quick links heading", "Quick links")), ...FOOTER_FIELDS] : [];
  const own = new Set(extra.map((f) => f.key));
  return [{ ...s, fields: [...fields.filter((f) => !own.has(f.key)), ...extra] }];
}

export const theme: ThemeDefinition = {
  ...base,
  // "display": the design sets its own type scale.
  typography: "display",
  editableSections: base.editableSections.flatMap(adapt),
};
export const lucintricTheme = theme;
export default theme;
