import {
  createStallThemeDefinition,
  type StallThemePresetOptions,
} from "@/components/themes/stall-kit/StallThemeDefinition";

export const ROSE_REVERIE_PRESET: StallThemePresetOptions = {
  code: "rose-reverie",
  name: "Rose Reverie",
  description:
    "Romantic editorial Pro-only stall theme for occasionwear, with warm rose-milk and shell surfaces, deep wine accents, Baskerville Old Face display headings, Georgia italic accents, and crisp two-decimal prices.",
  minPlan: "Stall Pro",
  freeOnPlans: ["stall-pro"],
  look: {
    headingFont: "Baskerville Old Face",
    bodyFont: "Segoe UI",
    headingStyle: "normal",
    headingWeight: "400",
    buttonStyle: "square",
    cardStyle: "square",
    iconSet: "signal",
    pageBackground: "none",
    pattern: "dots",
    status: { openBg: "#F4DFE0", openText: "#602F42", closedBg: "#FFF2EF", closedText: "#664C55" },
  },
  colorPresets: [
    {
      name: "Rose Reverie",
      background: "#FFF9F7",
      surface: "#F4DFE0",
      text: "#342128",
      muted: "#664C55",
      accent: "#602F42",
      accentText: "#FFFFFF",
      border: "#D9B9C0",
      details: {
        base: "#FFF9F7",
        cardBg: "#FFF9F7",
        bannerBg: "#F4DFE0",
        bannerText: "#342128",
        heroPink: "#F4DFE0",
        heroLilac: "#FFF2EF",
        heroSill: "#D9B9C0",
        featureBg: "#F4DFE0",
        tintBg: "#FFF2EF",
        shareBg: "#FFF9F7",
        shareText: "#342128",
        footerBg: "#FFF9F7",
        footerText: "#664C55",
        soldBg: "#342128",
        soldText: "#FFFFFF",
        stockBg: "#FFF2EF",
        stockText: "#602F42",
        btnBg: "#602F42",
        btnText: "#FFFFFF",
        btnLine: "#602F42",
        btn2Bg: "#FFF9F7",
        btn2Text: "#342128",
        btn2Line: "#D9B9C0",
      },
    },
    {
      name: "Shell Veil",
      background: "#FFF8F5",
      surface: "#F6E7E3",
      text: "#332224",
      muted: "#6B5254",
      accent: "#72394A",
      accentText: "#FFFFFF",
      border: "#DFC3BC",
      details: {
        base: "#FFF8F5",
        cardBg: "#FFF8F5",
        bannerBg: "#F6E7E3",
        bannerText: "#332224",
        heroPink: "#F2DDD7",
        heroLilac: "#FFF2EF",
        heroSill: "#DFC3BC",
        featureBg: "#F6E7E3",
        tintBg: "#FFF2EF",
        shareBg: "#FFF8F5",
        shareText: "#332224",
        footerBg: "#FFF8F5",
        footerText: "#6B5254",
        soldBg: "#332224",
        soldText: "#FFFFFF",
        stockBg: "#F6E7E3",
        stockText: "#72394A",
        btnBg: "#72394A",
        btnText: "#FFFFFF",
        btnLine: "#72394A",
        btn2Bg: "#FFF8F5",
        btn2Text: "#332224",
        btn2Line: "#DFC3BC",
      },
    },
    {
      name: "Midnight Plum",
      background: "#FAF6F8",
      surface: "#ECE0E6",
      text: "#2A1721",
      muted: "#5D4550",
      accent: "#4E2438",
      accentText: "#FFFFFF",
      border: "#CCB4BF",
      details: {
        base: "#FAF6F8",
        cardBg: "#FAF6F8",
        bannerBg: "#ECE0E6",
        bannerText: "#2A1721",
        heroPink: "#E5D3DC",
        heroLilac: "#F5EDF1",
        heroSill: "#CCB4BF",
        featureBg: "#ECE0E6",
        tintBg: "#F5EDF1",
        shareBg: "#FAF6F8",
        shareText: "#2A1721",
        footerBg: "#FAF6F8",
        footerText: "#5D4550",
        soldBg: "#2A1721",
        soldText: "#FFFFFF",
        stockBg: "#ECE0E6",
        stockText: "#4E2438",
        btnBg: "#4E2438",
        btnText: "#FFFFFF",
        btnLine: "#4E2438",
        btn2Bg: "#FAF6F8",
        btn2Text: "#2A1721",
        btn2Line: "#CCB4BF",
      },
    },
  ],
  sample: {
    stallName: "Rose Reverie",
    heroTitle: "Dressed for\nthe moment.",
    heroSubtitle: "THE OCCASION EDIT",
    bannerImage: "/themes/rose-reverie/hero/rose-satin-campaign.webp",
    bannerFocus: "center",
    avatarImage: "/themes/rose-reverie/seller/maia-initial.svg",
    location: "London, UK",
    bio: "Eveningwear, tailoring and the finishing pieces from my wardrobe.",
    socialShape: "square",
    socials: [
      { slug: "instagram", label: "Instagram", handle: "@rosereverie", bgColor: "#FFF9F7", fgColor: "#342128" },
      { slug: "tiktok", label: "TikTok", handle: "@rosereverie", bgColor: "#FFF9F7", fgColor: "#342128" },
    ],
    pinnedTitle: "Rose Satin Midi",
    pinnedMeta: "Rose pink / UK 10",
    pinnedPrice: 58,
    pinnedImage: "/themes/rose-reverie/pinned/rose-midi.webp",
    pinnedPostage: 4.49,
    pinnedPostageService: "Standard postage",
    pinnedCategory: "Dresses",
    pinnedDescription:
      "Bias-cut rose pink satin midi dress with draped cowl neckline. Lightly worn for one evening, freshly steamed and ready for its next invitation.",
    pinnedSize: "UK 10",
    pinnedCondition: "Like new",
    pinnedFacts: [
      { label: "Size", value: "UK 10" },
      { label: "Condition", value: "Like new" },
    ],
    shippingServices: [
      { id: "std-48", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: true, priceMinor: 449, days: "2–3 working days" },
      { id: "exp-24", carrierName: "DPD", serviceName: "Express", speed: "Express", tracked: true, priceMinor: 795, days: "Next working day" },
    ],
    pinnedGallery: [
      "/themes/rose-reverie/pinned/rose-midi.webp",
      "/themes/rose-reverie/editorial/staircase.webp",
      "/themes/rose-reverie/hero/campaign-print.webp",
    ],
    pinnedOneOfOne: true,
    pinnedDigital: false,
    embedEnabled: false,
    embedUrl: "",
    embedProviderLabel: "",
    embedTitle: "",
    embedArtist: "",
    embedCover: "",
    catalogHeading: "The finishing touches",
    categories: ["Dresses", "Tailoring", "Accessories"],
    items: [
      {
        id: "petal-mini-bag",
        title: "Petal Mini Bag",
        price: 36,
        postage: 4.49,
        category: "Accessories",
        image: "/themes/rose-reverie/items/petal-mini.webp",
        sold: false,
        size: "One size",
        condition: "New in",
      },
      {
        id: "satin-slingbacks",
        title: "Satin Slingbacks",
        price: 42,
        postage: 4.49,
        category: "Accessories",
        image: "/themes/rose-reverie/items/satin-slingbacks.webp",
        sold: false,
        size: "UK 5",
        condition: "Like new",
      },
      {
        id: "champagne-skirt-set",
        title: "Champagne Skirt Set",
        price: 64,
        postage: 4.49,
        category: "Tailoring",
        image: "/themes/rose-reverie/items/champagne-tailoring.webp",
        sold: false,
        size: "UK 10",
        condition: "Excellent",
      },
      {
        id: "silver-drop-earrings",
        title: "Silver Drop Earrings",
        price: 24,
        postage: 4.49,
        category: "Accessories",
        image: "/themes/rose-reverie/items/silver-drops.webp",
        sold: false,
        size: "One size",
        condition: "Like new",
      },
    ],
    cartItems: [
      {
        id: "pinned",
        name: "Rose Satin Midi",
        price: 58,
        postage: 4.49,
        image: "/themes/rose-reverie/cart-drawer/rose-midi.webp",
        meta: "Rose pink / UK 10",
      },
      {
        id: "petal-mini-bag",
        name: "Petal Mini Bag",
        price: 36,
        postage: 4.49,
        image: "/themes/rose-reverie/cart-drawer/petal-mini.webp",
        meta: "Dusty rose / One size",
      },
    ],
    shareUrl: "rosereverie.pixeocommerce.com",
    qrImage: "/themes/rose-reverie/share/demo-qr.svg",
  },
};

const roseReverieTheme = createStallThemeDefinition(ROSE_REVERIE_PRESET);
const gridToken = roseReverieTheme.editableTokens?.find((t) => t.key === "gridColumns");
if (gridToken) gridToken.defaultValue = "4";
const cornersToken = roseReverieTheme.editableTokens?.find((t) => t.key === "corners");
if (cornersToken) cornersToken.defaultValue = "none";

// Rose Reverie editable defaults & promo banner (theme-scoped, zero shared stall-kit edits).
const announcementSection = roseReverieTheme.editableSections?.find((s) => s.id === "announcement_bar");
if (announcementSection) {
  announcementSection.defaultEnabled = true;
  announcementSection.supportsToggle = true;
  for (const f of announcementSection.fields) {
    if (f.key === "text") {
      f.defaultValue = "Occasionwear from Maia's wardrobe";
      f.liveValue = "Welcome to our stall";
      f.isDemo = true;
    }
  }
}

const profileSection = roseReverieTheme.editableSections?.find((s) => s.id === "profile");
if (profileSection) {
  for (const f of profileSection.fields) {
    if (f.key === "heroTitle") {
      f.defaultValue = "Dressed for\nthe moment.";
      f.liveValue = "The collection";
      f.isDemo = true;
    } else if (f.key === "heroSubtitle") {
      f.defaultValue = "The occasion edit";
      f.liveValue = "Browse all items";
      f.isDemo = true;
    }
  }
  profileSection.fields.push(
    {
      key: "sellerName",
      label: "Seller name",
      type: "text",
      defaultValue: "Maia",
      liveValue: "",
      isDemo: true,
    },
    {
      key: "polaroidOneImage",
      label: "Hero polaroid 1",
      type: "image",
      defaultValue: "/themes/rose-reverie/hero/campaign-print.webp",
      helpText: "Small polaroid photo on the hero. Keep focal point centred.",
    },
    {
      key: "polaroidTwoImage",
      label: "Hero polaroid 2",
      type: "image",
      defaultValue: "/themes/rose-reverie/hero/accessory-print.webp",
      helpText: "Second small polaroid photo on the hero.",
    },
    {
      key: "categoryStrip",
      label: "Category strip under hero",
      type: "text",
      defaultValue: "Dresses / Tailoring / Accessories",
      liveValue: "",
      isDemo: true,
    }
  );
}

const catalogSection = roseReverieTheme.editableSections?.find((s) => s.id === "catalog");
if (catalogSection) {
  for (const f of catalogSection.fields) {
    if (f.key === "heading") {
      f.liveValue = "All items";
      f.isDemo = true;
    }
  }
}

const pinnedSection = roseReverieTheme.editableSections?.find((s) => s.id === "pinned_item");
if (pinnedSection) {
  pinnedSection.fields.push({
    key: "secondaryImage",
    label: "Second editorial photo (desktop)",
    type: "image",
    defaultValue: "/themes/rose-reverie/editorial/staircase.webp",
    helpText: "Optional portrait beside the pinned item on desktop.",
  });
}

if (roseReverieTheme.editableSections) {
  const promoBannerSection = {
    id: "promo_banner",
    type: "stall_promo_banner",
    zone: "page" as const,
    pages: ["home" as const],
    label: "Promo banner",
    helpTip: { text: "Full-width editorial banner between the pinned item and the share box." },
    supportsToggle: true,
    defaultEnabled: true,
    reorderable: true,
    fields: [
      { key: "eyebrow", label: "Eyebrow", type: "text" as const, defaultValue: "The dressing room", liveValue: "", isDemo: true },
      { key: "heading", label: "Heading", type: "text" as const, defaultValue: "A little more rose", liveValue: "Browse all items", isDemo: true },
      { key: "buttonLabel", label: "Button label", type: "text" as const, defaultValue: "Explore items", liveValue: "Browse items", isDemo: true },
      { key: "buttonUrl", label: "Button link", type: "url" as const, defaultValue: "" },
      {
        key: "image",
        label: "Banner image (1600 × 520)",
        type: "image" as const,
        defaultValue: "/themes/rose-reverie/banners/dressing-room.webp",
        helpText: "Recommended 1600 × 520 px (approx. 3:1 wide). Keep faces on the right half on desktop.",
      },
    ],
  };
  const shareIdx = roseReverieTheme.editableSections.findIndex((s) => s.id === "share_stall");
  if (shareIdx >= 0) {
    roseReverieTheme.editableSections.splice(shareIdx, 0, promoBannerSection);
  } else {
    roseReverieTheme.editableSections.push(promoBannerSection);
  }
}

// This page has a fixed layout, so the sign-up box sits before the share block and has no up/down arrows.
const newsletterSection = roseReverieTheme.editableSections?.find((s) => s.id === "newsletter");
if (newsletterSection) newsletterSection.reorderable = false;

export const theme = roseReverieTheme;
export default roseReverieTheme;
