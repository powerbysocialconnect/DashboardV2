import {
  createStallThemeDefinition,
  type StallThemePresetOptions,
} from "@/components/themes/stall-kit/StallThemeDefinition";
import type { ThemeColorPreset, ThemeFieldDefinition } from "@/lib/themes/types";

const A = "/themes/foil-pop";

/** Builds one palette from its few real colours; everything else follows them. */
function palette(
  name: string,
  c: { paper: string; card: string; ink: string; muted: string; accent: string; onAccent: string; lilac: string; line: string; glow: string }
): ThemeColorPreset {
  return {
    name,
    background: c.paper,
    surface: c.lilac,
    text: c.ink,
    muted: c.muted,
    accent: c.accent,
    accentText: c.onAccent,
    border: c.line,
    details: {
      base: c.card,
      cardBg: c.card,
      bannerBg: c.accent,
      bannerText: c.onAccent,
      heroPink: c.lilac,
      heroLilac: c.glow,
      heroSill: c.line,
      featureBg: c.lilac,
      tintBg: c.lilac,
      shareBg: c.accent,
      shareText: c.onAccent,
      footerBg: c.paper,
      footerText: c.muted,
      soldBg: c.ink,
      soldText: c.paper,
      stockBg: c.lilac,
      stockText: c.ink,
      btnBg: c.accent,
      btnText: c.onAccent,
      btnLine: c.accent,
      btn2Bg: c.card,
      btn2Text: c.ink,
      btn2Line: c.line,
    },
  };
}

const demoItem = (id: string, title: string, price: number, postage: number, category: string, size: string) => ({
  id,
  title,
  price,
  postage,
  category,
  image: `${A}/items/${id}.webp`,
  sold: false,
  size,
  condition: "",
});

export const FOIL_POP_PRESET: StallThemePresetOptions = {
  code: "foil-pop",
  name: "Foil Pop",
  description:
    "Glossy Y2K Pro-only stall theme for accessories, with a royal blue hero panel, lilac surfaces, a heavy two-tone headline and a foil detail photo on the pinned item.",
  minPlan: "Stall Pro",
  freeOnPlans: ["stall-pro"],
  look: {
    headingFont: "Arial",
    bodyFont: "Segoe UI",
    headingStyle: "normal",
    headingWeight: "400",
    buttonStyle: "pill",
    cardStyle: "border",
    iconSet: "signal",
    pageBackground: "none",
    pattern: "dots",
    status: { openBg: "#E4E0FB", openText: "#272398", closedBg: "#FFFFFF", closedText: "#494461" },
  },
  colorPresets: [
    palette("Foil Pop", { paper: "#F3F2FB", card: "#FFFFFF", ink: "#17172A", muted: "#494461", accent: "#272398", onAccent: "#FFFFFF", lilac: "#E4E0FB", line: "#8D87AA", glow: "#D5CCFF" }),
    palette("Ultraviolet", { paper: "#F6F1FC", card: "#FFFFFF", ink: "#1F1030", muted: "#54416A", accent: "#4B1D8F", onAccent: "#FFFFFF", lilac: "#EBDEFB", line: "#9A85B5", glow: "#DCC2FF" }),
    palette("Cyber Teal", { paper: "#EFF8F8", card: "#FFFFFF", ink: "#0F2326", muted: "#3D5A5E", accent: "#0B4F57", onAccent: "#FFFFFF", lilac: "#D9EFEF", line: "#739A9E", glow: "#AEEBE8" }),
    palette("Cherry Gloss", { paper: "#FCF2F5", card: "#FFFFFF", ink: "#2B1119", muted: "#65404C", accent: "#8C1440", onAccent: "#FFFFFF", lilac: "#F8DEE6", line: "#AE8290", glow: "#FFC6D8" }),
  ],
  sample: {
    stallName: "Afterflash",
    heroTitle: "Dress to\nflash.",
    heroSubtitle: "Chrome, patent and lilac for after dark.",
    bannerImage: `${A}/hero/flash-accessories.webp`,
    bannerFocus: "center",
    avatarImage: `${A}/seller/foil-pop-mark.svg`,
    location: "Manchester, UK",
    bio: "Pre-loved bags, eyewear and accessories.",
    socialShape: "circle",
    socials: [{ slug: "instagram", label: "Instagram", handle: "@afterflash", bgColor: "", fgColor: "" }],
    pinnedTitle: "Mirror Crescent Bag",
    pinnedMeta: "Metallic silver · Very good",
    pinnedPrice: 48,
    pinnedImage: `${A}/pinned/mirror-crescent.webp`,
    pinnedPostage: 4.49,
    pinnedPostageService: "Standard postage",
    pinnedCategory: "Bags",
    pinnedDescription: "Foil finish, zip closure and shoulder strap.",
    pinnedSize: "Metallic silver",
    pinnedCondition: "Very good",
    shippingServices: [
      { id: "std-48", carrierName: "Royal Mail", serviceName: "Tracked 48", speed: "Standard", tracked: true, priceMinor: 449, days: "2–3 working days" },
      { id: "exp-24", carrierName: "DPD", serviceName: "Next Day", speed: "Express", tracked: true, priceMinor: 795, days: "Next working day" },
    ],
    pinnedGallery: [`${A}/pinned/mirror-crescent.webp`, `${A}/item-gallery/zipper.webp`],
    pinnedOneOfOne: true,
    pinnedDigital: false,
    embedEnabled: false,
    embedUrl: "",
    embedProviderLabel: "",
    embedTitle: "",
    embedArtist: "",
    embedCover: "",
    catalogHeading: "Browse items",
    categories: ["Bags", "Accessories"],
    items: [
      demoItem("violet-wrap", "Violet Wrap", 26, 3.49, "Accessories", "Lilac shield lens"),
      demoItem("patent-mini", "Patent Mini", 38, 4.49, "Bags", "Gloss black finish"),
      demoItem("chrome-clips", "Chrome Clips", 14, 3.49, "Accessories", "Set of two"),
      demoItem("orbit-ring", "Orbit Ring", 18, 3.49, "Accessories", "Lilac resin inlay"),
    ],
    cartItems: [
      { id: "pinned", name: "Mirror Crescent Bag", price: 48, postage: 4.49, image: `${A}/cart/mirror-crescent.webp`, meta: "Metallic silver" },
      { id: "patent-mini", name: "Patent Mini", price: 38, postage: 4.49, image: `${A}/cart/patent-mini.webp`, meta: "Gloss patent" },
    ],
    shareUrl: "afterflash.pixeocommerce.com",
    qrImage: `${A}/share/demo-qr.png`,
  },
};

const theme = createStallThemeDefinition(FOIL_POP_PRESET);
const section = (id: string) => theme.editableSections?.find((s) => s.id === id);

/** A wording field: the live value is what a stall with its own items starts from. */
const words = (key: string, label: string, demo: string, live = demo): ThemeFieldDefinition => ({
  key,
  label,
  type: "text",
  isDemo: true,
  defaultValue: demo,
  liveValue: live,
});

/** Changes what a kit field starts with, in the demo and on a live stall. */
const set = (sectionId: string, key: string, demo: string, live = demo) => {
  const field = section(sectionId)?.fields.find((f) => f.key === key);
  if (field) Object.assign(field, { isDemo: true, defaultValue: demo, liveValue: live });
};

const picture = (key: string, label: string, defaultValue: string, helpText: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "image",
  defaultValue,
  helpText,
});

section("header")?.fields.push(
  picture("logoImage", "Logo mark", `${A}/seller/foil-pop-mark.svg`, "400 × 400 px square. Keep the mark inside the central 196 px circle."),
  words("itemsLabel", "Items menu button", "Items"),
  words("allItemsLabel", "All items choice", "All items")
);
// The mockup has no preview badge; sellers can still switch it on.
const badge = section("header")?.fields.find((f) => f.key === "showSampleBadge");
if (badge) badge.defaultValue = false;

const profile = section("profile");
if (profile) {
  const headline = profile.fields.find((f) => f.key === "heroTitle");
  if (headline) {
    headline.type = "textarea";
    headline.hint = "Two lines: the second line takes the lighter colour.";
    headline.liveValue = "The collection";
  }
  profile.fields.push(
    words("heroEyebrow", "Line above the headline", "Y2K accessories", ""),
    words("heroButtonLabel", "Banner button", "Browse items", "Browse all items"),
    { key: "heroButtonUrl", label: "Banner button link", type: "url", defaultValue: "" }
  );
}

section("pinned_item")?.fields.push(
  picture("secondaryImage", "Foil detail photo", `${A}/pinned/foil-detail.webp`, "1200 × 1200 px square. Keep the detail inside the central 4:5 area."),
  words("detailCaption", "Detail photo caption", "Foil finish · detail", "Photo 2")
);

section("catalog")
  ?.fields.find((f) => f.key === "items")
  ?.itemFields?.push({ key: "postage", label: "Postage (£)", type: "number", defaultValue: 3.49, min: 0, step: 0.01 });

set("profile", "messageButtonLabel", "Message");
set("share_stall", "heading", "Share {name}");
const shareHeading = section("share_stall")?.fields.find((f) => f.key === "heading");
if (shareHeading) shareHeading.hint = "{name} is replaced by your stall name.";
section("share_stall")?.fields.push(words("caption", "Line under the heading", "Scan to open the stall."));

if (theme.editableSections) {
  const footerAt = theme.editableSections.findIndex((s) => s.id === "footer");
  theme.editableSections.splice(footerAt < 0 ? theme.editableSections.length : footerAt, 0, {
    id: "item_page",
    type: "stall_item_page",
    zone: "page",
    pages: ["product", "cart"],
    label: "Item page and cart",
    helpTip: { text: "Wording and demo photos of the item page and the cart drawer." },
    supportsToggle: false,
    reorderable: false,
    fields: [
      words("eyebrow", "Line above the item name", "Y2K accessories", ""),
      words("detailsHeading", "Details heading", "Bag details", "Item details"),
      picture("secondPhoto", "Demo second item photo", `${A}/item-gallery/zipper.webp`, "1200 × 1200 px square. Your own items use their own photos."),
      words("thumbCaption", "Demo second photo caption", "Zip and hardware", ""),
      words("addLabel", "Add to cart button", "Add to cart"),
      words("messageLabel", "Message button", "Message seller"),
      words("reportItemLabel", "Report item button", "Report item"),
      words("moreHeading", "More items heading", "More from this stall"),
      words("cartHeading", "Cart heading", "Your cart"),
      words("checkoutLabel", "Checkout button", "Checkout"),
      words("postageHeading", "Postage heading", "Postage"),
      words("offerLabel", "Offer button", "Make an offer"),
      words("emptyHeading", "Empty cart message", "Your cart is empty."),
      words("keepBrowsingLabel", "Empty cart button", "Keep browsing"),
    ],
  });
}

// Extra banner, photo and background slots. All start switched off, so the page matches the mockup until the owner turns one on.
if (theme.editableSections) {
  const extra = (id: string, type: string, label: string, help: string, fields: ThemeFieldDefinition[]) => ({
    id,
    type,
    zone: "page" as const,
    pages: ["home" as const],
    label,
    helpTip: { text: help },
    supportsToggle: true,
    defaultEnabled: false,
    reorderable: type !== "stall_backdrop",
    fields,
  });
  const banner = (id: string, label: string, file: string, heading: string, live: string) =>
    extra(id, "stall_promo_banner", label, "A wide photo banner with a heading and a button.", [
      words("eyebrow", "Line above the heading", "Y2K accessories", ""),
      words("heading", "Heading", heading, live),
      words("buttonLabel", "Button label", "Browse items", "Browse all items"),
      { key: "buttonUrl", label: "Button link", type: "url", defaultValue: "" },
      picture("image", "Banner photo", `${A}/banners/${file}`, "1600 × 520 px (40:13). Keep the subject inside x 440 to 1160 and y 72 to 448."),
    ]);
  const at = theme.editableSections.findIndex((s) => s.id === "share_stall");
  theme.editableSections.splice(
    at < 0 ? theme.editableSections.length : at,
    0,
    banner("promo_banner", "Promo banner", "mirror-lineup.webp", "Mirror finish", "The collection"),
    extra("section_photos", "stall_section_photos", "Two photos", "Two square photos side by side, each with a caption.", [
      picture("firstPhoto", "Left photo", `${A}/section-photos/crescent-zip.webp`, "1200 × 1200 px square (1:1). Keep the subject inside the central 80%."),
      words("firstCaption", "Left caption", "Zip detail", "Photo 1"),
      picture("secondPhoto", "Right photo", `${A}/section-photos/shield-lens.webp`, "1200 × 1200 px square (1:1). Keep the subject inside the central 80%."),
      words("secondCaption", "Right caption", "Lens detail", "Photo 2"),
    ]),
    banner("promo_banner_2", "Second promo banner", "violet-optics.webp", "Violet tint", "Browse all items"),
    extra("page_background", "stall_backdrop", "Home page background", "A picture behind the whole home page.", [
      picture("image", "Background picture", `${A}/backgrounds/studio-light.png`, "1920 × 1200 px (16:10). Phones show the central strip about 547 px wide, so keep it quiet."),
    ])
  );
}

export { theme };
export default theme;
