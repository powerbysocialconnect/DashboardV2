import {
  createStallThemeDefinition,
  type StallThemePresetOptions,
} from "@/components/themes/stall-kit/StallThemeDefinition";

export const NOIR_EDITORIAL_PRESET: StallThemePresetOptions = {
  code: "noir-editorial",
  name: "Noir Editorial",
  description:
    "Monochrome Pro-only editorial stall theme inspired by sharp eveningwear campaigns, with studio silver and crisp white surfaces, deep ink accents, Baskerville Old Face display headings, italic accents, script flair, and exact two-decimal prices.",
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
    status: { openBg: "#F0F0F2", openText: "#151518", closedBg: "#E9E9EB", closedText: "#55555B" },
  },
  colorPresets: [
    {
      name: "Noir Editorial",
      background: "#FFFFFF",
      surface: "#F0F0F2",
      text: "#151518",
      muted: "#55555B",
      accent: "#151518",
      accentText: "#FFFFFF",
      border: "#A5A5A8",
      details: {
        base: "#FFFFFF",
        cardBg: "#FFFFFF",
        bannerBg: "#E9E9EB",
        bannerText: "#151518",
        heroPink: "#E9E9EB",
        heroLilac: "#F0F0F2",
        heroSill: "#A5A5A8",
        featureBg: "#F0F0F2",
        tintBg: "#F0F0F2",
        shareBg: "#FFFFFF",
        shareText: "#151518",
        footerBg: "#FFFFFF",
        footerText: "#55555B",
        soldBg: "#151518",
        soldText: "#FFFFFF",
        stockBg: "#F0F0F2",
        stockText: "#151518",
        btnBg: "#151518",
        btnText: "#FFFFFF",
        btnLine: "#151518",
        btn2Bg: "#FFFFFF",
        btn2Text: "#151518",
        btn2Line: "#A5A5A8",
      },
    },
    {
      name: "Muted Plum",
      background: "#FFFFFF",
      surface: "#F2EFF2",
      text: "#1E1920",
      muted: "#5B535E",
      accent: "#4D3C4B",
      accentText: "#FFFFFF",
      border: "#B0A9B0",
      details: {
        base: "#FFFFFF",
        cardBg: "#FFFFFF",
        bannerBg: "#ECE8EC",
        bannerText: "#1E1920",
        heroPink: "#ECE8EC",
        heroLilac: "#F2EFF2",
        heroSill: "#B0A9B0",
        featureBg: "#F2EFF2",
        tintBg: "#F2EFF2",
        shareBg: "#FFFFFF",
        shareText: "#1E1920",
        footerBg: "#FFFFFF",
        footerText: "#5B535E",
        soldBg: "#4D3C4B",
        soldText: "#FFFFFF",
        stockBg: "#F2EFF2",
        stockText: "#4D3C4B",
        btnBg: "#4D3C4B",
        btnText: "#FFFFFF",
        btnLine: "#4D3C4B",
        btn2Bg: "#FFFFFF",
        btn2Text: "#1E1920",
        btn2Line: "#B0A9B0",
      },
    },
  ],
  sample: {
    stallName: "Vesper Assembly",
    heroTitle: "AFTER\nHOURS.",
    heroSubtitle: "Going-out sets, dresses and sharp separates.",
    bannerImage: "/themes/noir-editorial/hero/after-hours-trio.png",
    bannerFocus: "center",
    avatarImage: "/themes/noir-editorial/seller/vesper-assembly-mark.svg",
    location: "Leeds, UK",
    bio: "Going-out fashion, styled by Keira.",
    socialShape: "square",
    socials: [
      { slug: "instagram", label: "Instagram", handle: "@vesperassembly", bgColor: "#FFFFFF", fgColor: "#151518" },
      { slug: "tiktok", label: "TikTok", handle: "@vesperassembly", bgColor: "#FFFFFF", fgColor: "#151518" },
    ],
    pinnedTitle: "After Hours Zip Set",
    pinnedMeta: "Black · Two-piece set",
    pinnedPrice: 46,
    pinnedImage: "/themes/noir-editorial/pinned/after-hours-zip-set.png",
    pinnedPostage: 3.49,
    pinnedPostageService: "Standard tracked",
    pinnedCategory: "Sets",
    pinnedDescription: "A fitted zip jacket with high-rise flared trousers. Set includes the zip jacket and matching trousers.",
    pinnedSize: "S",
    pinnedCondition: "New in",
    pinnedFacts: [
      { label: "Size", value: "S" },
      { label: "Condition", value: "New in" },
    ],
    shippingServices: [
      { id: "std-48", carrierName: "Royal Mail", serviceName: "Standard tracked", speed: "Standard", tracked: true, priceMinor: 349, days: "2–3 working days" },
      { id: "exp-24", carrierName: "DPD", serviceName: "Express tracked", speed: "Express", tracked: true, priceMinor: 795, days: "Next working day" },
    ],
    pinnedGallery: [
      "/themes/noir-editorial/item-gallery/zip-set-front.png",
      "/themes/noir-editorial/item-gallery/zip-set-back.png",
      "/themes/noir-editorial/item-gallery/zip-set-detail.png",
    ],
    pinnedOneOfOne: false,
    pinnedDigital: false,
    embedEnabled: false,
    embedUrl: "",
    embedProviderLabel: "",
    embedTitle: "",
    embedArtist: "",
    embedCover: "",
    catalogHeading: "New in",
    categories: ["Sets", "Dresses", "Tops", "Boots"],
    items: [
      {
        id: "studio-waistcoat-set",
        title: "Studio Waistcoat Set",
        price: 38,
        postage: 3.49,
        category: "Sets",
        image: "/themes/noir-editorial/items/studio-waistcoat.png",
        sold: false,
        size: "S",
        condition: "New in",
      },
      {
        id: "asymmetric-midi-dress",
        title: "Asymmetric Midi Dress",
        price: 32,
        postage: 3.49,
        category: "Dresses",
        image: "/themes/noir-editorial/items/asymmetric-midi.png",
        sold: false,
        size: "S",
        condition: "Just dropped",
      },
      {
        id: "pearl-corset-top",
        title: "Pearl Corset Top",
        price: 24,
        postage: 3.49,
        category: "Tops",
        image: "/themes/noir-editorial/items/pearl-corset.png",
        sold: false,
        size: "XS",
        condition: "Excellent",
      },
      {
        id: "point-knee-boots",
        title: "Point Knee Boots",
        price: 52,
        postage: 4.49,
        category: "Boots",
        image: "/themes/noir-editorial/items/point-knee-boots.png",
        sold: false,
        size: "UK 5",
        condition: "Like new",
      },
    ],
    cartItems: [
      {
        id: "pinned",
        name: "After Hours Zip Set",
        price: 46,
        postage: 3.49,
        image: "/themes/noir-editorial/cart/zip-set.png",
        meta: "Black · S",
      },
      {
        id: "asymmetric-midi-dress",
        name: "Asymmetric Midi Dress",
        price: 32,
        postage: 3.49,
        image: "/themes/noir-editorial/cart/asymmetric-midi.png",
        meta: "Black · S",
      },
    ],
    shareUrl: "vesperassembly.pixeocommerce.com",
    qrImage: "/themes/noir-editorial/share/demo-qr.png",
  },
};

const noirEditorialTheme = createStallThemeDefinition(NOIR_EDITORIAL_PRESET);
const gridToken = noirEditorialTheme.editableTokens?.find((t) => t.key === "gridColumns");
if (gridToken) gridToken.defaultValue = "4";
const cornersToken = noirEditorialTheme.editableTokens?.find((t) => t.key === "corners");
if (cornersToken) cornersToken.defaultValue = "none";

const announcementSection = noirEditorialTheme.editableSections?.find((s) => s.id === "announcement_bar");
if (announcementSection) {
  announcementSection.defaultEnabled = true;
  announcementSection.supportsToggle = true;
  for (const f of announcementSection.fields) {
    if (f.key === "text") {
      f.defaultValue = "New drops weekly";
      f.liveValue = "Welcome to our stall";
      f.isDemo = true;
    }
  }
}

const headerSection = noirEditorialTheme.editableSections?.find((s) => s.id === "header");
if (headerSection) {
  headerSection.fields.push(
    { key: "homeLabel", label: "Home nav label", type: "text", defaultValue: "Stall", liveValue: "Stall", isDemo: true },
    { key: "itemsLabel", label: "Items menu label", type: "text", defaultValue: "Items", liveValue: "Items", isDemo: true },
    { key: "allLabel", label: "All items label", type: "text", defaultValue: "All items", liveValue: "All items", isDemo: true }
  );
}

const profileSection = noirEditorialTheme.editableSections?.find((s) => s.id === "profile");
if (profileSection) {
  for (const f of profileSection.fields) {
    if (f.key === "heroTitle") {
      f.defaultValue = "AFTER\nHOURS.";
      f.liveValue = "The collection";
      f.isDemo = true;
    } else if (f.key === "heroSubtitle") {
      f.defaultValue = "Going-out sets, dresses and sharp separates.";
      f.liveValue = "Browse all items.";
      f.isDemo = true;
    }
  }
  profileSection.fields.push(
    { key: "heroScript", label: "Hero script line", type: "text", defaultValue: "The late edit", liveValue: "", isDemo: true },
    { key: "heroWatermark", label: "Hero watermark text", type: "text", defaultValue: "VA", liveValue: "", isDemo: true },
    { key: "heroButtonLabel", label: "Hero button label", type: "text", defaultValue: "Browse items", liveValue: "Browse items", isDemo: true },
    { key: "heroButtonUrl", label: "Hero button link", type: "url", defaultValue: "" }
  );
}

const catalogSection = noirEditorialTheme.editableSections?.find((s) => s.id === "catalog");
if (catalogSection) {
  for (const f of catalogSection.fields) {
    if (f.key === "heading") {
      f.defaultValue = "New in";
      f.liveValue = "All items";
      f.isDemo = true;
    }
  }
}

if (noirEditorialTheme.editableSections) {
  const promoBannerSection = {
    id: "promo_banner",
    type: "stall_promo_banner",
    zone: "page" as const,
    pages: ["home" as const],
    label: "Second campaign banner",
    helpTip: { text: "Full-bleed 1600 × 520 px campaign banner below the New in grid." },
    supportsToggle: true,
    defaultEnabled: true,
    reorderable: true,
    fields: [
      { key: "scriptLine", label: "Script line", type: "text" as const, defaultValue: "Make it an evening", liveValue: "", isDemo: true },
      { key: "heading", label: "Headline", type: "text" as const, defaultValue: "THE NIGHT IS YOURS.", liveValue: "Browse the stall", isDemo: true },
      { key: "buttonLabel", label: "Button label", type: "text" as const, defaultValue: "Browse items", liveValue: "Browse items", isDemo: true },
      { key: "buttonUrl", label: "Button link", type: "url" as const, defaultValue: "" },
      { key: "image", label: "Banner image (1902 × 827)", type: "image" as const, defaultValue: "/themes/noir-editorial/banner/evening-edit.png", helpText: "Recommended 1902 × 827 px (2.3:1). Keep the central area clear for the headline." },
    ],
  };
  const tickerSection = {
    id: "ticker_strip",
    type: "stall_ticker_strip",
    zone: "page" as const,
    pages: ["home" as const],
    label: "Ticker strip",
    helpTip: { text: "Scrolling black marquee bar above the share section (respects reduced motion)." },
    supportsToggle: true,
    defaultEnabled: true,
    reorderable: true,
    fields: [
      { key: "text", label: "Ticker text", type: "text" as const, defaultValue: "New drops weekly", liveValue: "Browse all items", isDemo: true },
      { key: "speedSeconds", label: "Speed (seconds per loop)", type: "text" as const, defaultValue: "24", liveValue: "24", isDemo: true },
    ],
  };
  const shareIdx = noirEditorialTheme.editableSections.findIndex((s) => s.id === "share_stall");
  if (shareIdx >= 0) {
    noirEditorialTheme.editableSections.splice(shareIdx, 0, promoBannerSection, tickerSection);
  } else {
    noirEditorialTheme.editableSections.push(promoBannerSection, tickerSection);
  }
}

// This page has a fixed layout, so the sign-up box sits before the share block and has no up/down arrows.
const newsletterSection = noirEditorialTheme.editableSections?.find((s) => s.id === "newsletter");
if (newsletterSection) newsletterSection.reorderable = false;

export const theme = noirEditorialTheme;
export default noirEditorialTheme;
