import { createShopKitTheme } from "@/lib/themes/shopKit";

const IMG = "/themes/shop-base";

/**
 * Preview-only base for the new shop themes (see lib/themes/shopKit.ts). A real theme
 * copies this folder, gives it its own code, tokens and sample words, and drops `draft`.
 */
export const shopBaseTheme = createShopKitTheme({
  code: "shop-base",
  name: "Shop base",
  draft: true,
  tokens: {
    background: "#f7f6f3",
    surface: "#eeece7",
    text: "#141413",
    muted: "#57554f",
    accent: "#141413",
    accentText: "#ffffff",
    border: "#d9d6ce",
    headingFont: "Inter",
    bodyFont: "Inter",
    labelFont: "IBM Plex Mono",
    radius: 8,
    buttonStyle: "pill",
  },
  content: {
    announcement: "New arrivals are in",
    logoText: "Your shop",
    heroPanels: [
      {
        image: `${IMG}/hero-1.svg`,
        eyebrow: "New in",
        heading: "Made to be used",
        text: "A short line about your newest range.",
        buttonLabel: "Shop new in",
        buttonLink: "/collections/all",
      },
      {
        image: `${IMG}/hero-2.svg`,
        eyebrow: "Essentials",
        heading: "Everyday picks",
        text: "A short line about your best loved things.",
        buttonLabel: "Shop essentials",
        buttonLink: "/collections/all",
      },
    ],
    slider: { eyebrow: "Just arrived", heading: "Latest products", linkLabel: "View all" },
    collections: {
      eyebrow: "Browse",
      heading: "Shop by collection",
      tiles: [1, 2, 3, 4].map((n) => ({
        image: `${IMG}/tile-${n}.svg`,
        title: ["Clothing", "Accessories", "Home", "Gifts"][n - 1],
        text: "",
        buttonLabel: "Shop now",
        link: "/collections/all",
      })),
    },
    menuPanels: [
      {
        menu: "Shop",
        image: `${IMG}/tile-1.svg`,
        heading: "This season",
        text: "Put a picture and a few words next to your submenu.",
        linkLabel: "Explore",
        link: "/collections/all",
      },
    ],
    sizeGuide: {
      columns: "Size, Chest (cm), Waist (cm)",
      rows: [
        { size: "S", values: "91-96, 76-81" },
        { size: "M", values: "97-102, 82-87" },
        { size: "L", values: "103-109, 88-94" },
        { size: "XL", values: "110-117, 95-102" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "Regular fit. If you are between sizes, choose the larger one.",
    },
    specs: {
      heading: "Details",
      rows: [
        { label: "Size", value: "Add the measurements", category: "" },
        { label: "Finish", value: "Add the finish", category: "" },
        { label: "Coverage", value: "Add how far it goes", category: "" },
      ],
    },
  },
});

export const theme = shopBaseTheme;
export default shopBaseTheme;
