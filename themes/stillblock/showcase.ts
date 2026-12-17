import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/stillblock";
const SIZES = ["XS", "S", "M", "L", "XL"];
const all = "/collections/all";

/** One colour per product, with sizes; `out` sizes have no stock. */
function options(key: string, price: number, colour: string, sizes: string[], out: string[]) {
  const colourValue = { id: `ov-${key}-colour`, value: colour };
  const sizeValues = sizes.map((value) => ({ id: `ov-${key}-${value}`, value }));
  return {
    product_option_groups: [
      { id: `og-${key}-colour`, name: "Colour", position: 0, product_option_values: [colourValue] },
      { id: `og-${key}-size`, name: "Size", position: 1, product_option_values: sizeValues },
    ],
    product_variants: sizeValues.map((size) => ({
      id: `var-${key}-${size.value}`,
      sku: `DEMO-${key}-${size.value}`,
      price,
      compare_at_price: null,
      stock: out.includes(size.value) ? 0 : 20,
      active: true,
      is_default: size.value === "M",
      product_variant_options: [
        { option_value_id: colourValue.id, product_option_values: { ...colourValue, option_group_id: `og-${key}-colour` } },
        { option_value_id: size.id, product_option_values: { ...size, option_group_id: `og-${key}-size` } },
      ],
    })),
  };
}

// pc-allow: the colours of the sample clothes, shown as swatches on the demo product pages
const SWATCHES: Record<string, string> = { Volt: "#9BAE33", Black: "#171717", Sand: "#D8CDB8", "Washed black": "#3A3A3C", Sage: "#7F8B70", Navy: "#1F2A40", Charcoal: "#3B3D3F", "Ink blue": "#35405F", Ash: "#8A8D91", Grape: "#4A2537", Chalk: "#E8E4DA" };

type Item = [slug: string, name: string, price: number, category: "Outerwear" | "Tops" | "Bottoms", colour: string];

const items: Item[] = [
  ["circuit-zip-hoodie", "Circuit Zip Hoodie", 64, "Outerwear", "Volt"],
  ["flight-bomber", "Flight Bomber", 105, "Outerwear", "Black"],
  ["dune-pullover", "Dune Pullover", 62, "Tops", "Sand"],
  ["washed-block-hoodie", "Washed Block Hoodie", 68, "Tops", "Washed black"],
  ["field-utility-jacket", "Field Utility Jacket", 94, "Outerwear", "Sage"],
  ["volt-crop-crew", "Volt Crop Crew", 48, "Tops", "Volt"],
  ["night-heavy-tee", "Night Heavy Tee", 34, "Tops", "Navy"],
  ["boulder-fleece", "Boulder Fleece", 78, "Outerwear", "Charcoal"],
  ["tempo-rugby", "Tempo Rugby", 58, "Tops", "Ink blue"],
  ["depot-cargo", "Depot Cargo", 74, "Bottoms", "Black"],
  ["ash-double-zip", "Ash Double Zip", 70, "Outerwear", "Ash"],
  ["transit-anorak", "Transit Anorak", 92, "Outerwear", "Black"],
  ["grape-box-crew", "Grape Box Crew", 56, "Tops", "Grape"],
  ["chalk-heavy-tee", "Chalk Heavy Tee", 34, "Tops", "Chalk"],
  ["signal-coach-jacket", "Signal Coach Jacket", 86, "Outerwear", "Volt"],
  ["wave-quilt-vest", "Wave Quilt Vest", 80, "Outerwear", "Navy"],
];

const HERO_VIEWS = ["circuit-front", "circuit-back", "circuit-detail"].map((f) => `${IMG}/product/${f}.png`);

/** Demo data for `?showcase=1`: the sample menu and sixteen products. */
export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "STILLBLOCK",
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "About",
        content:
          "Stillblock is a sample streetwear store that puts the catalogue first: clear photos, plain prices and a short path to the cart. Each store owner writes their own story here.",
        image_url: `${IMG}/product/circuit-detail.png`,
        image_alt: "Close view of a zip on a cotton fleece hoodie",
        image_position: "left",
        ctaLabel: "Shop all",
        ctaLink: all,
      },
    ],
  },
  products: items.map(([slug, name, price, category, colour]) => {
    const hero = slug === "circuit-zip-hoodie";
    return {
      name,
      price,
      image: hero ? HERO_VIEWS[0] : `${IMG}/catalog/${slug}.png`,
      gallery: hero ? HERO_VIEWS.slice(1) : undefined,
      description: hero
        ? "Heavyweight cotton fleece with a relaxed fit. Finished with a metal zip and ribbed cuffs."
        : "Sample product description. A relaxed everyday fit in the colour shown.",
      extra: {
        ...options(slug, price, colour, hero ? [...SIZES, "XXL"] : SIZES, slug === "flight-bomber" ? ["XS"] : []),
        categories: { id: `demo-${category.toLowerCase()}`, name: category, slug: category.toLowerCase() },
        custom_content: { swatches: { [colour]: SWATCHES[colour] }, tabs: { details: { intro: "Sample details: cotton fleece. Machine wash cold, inside out." } } },
      },
    };
  }),
  socialLinks: { instagram: "https://www.instagram.com/" },
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    {
      title: "Catalog",
      slug: "",
      href: all,
      children: [
        { title: "Shop all", slug: "", href: all },
        { title: "Outerwear", slug: "", href: all },
        { title: "New arrivals", slug: "", href: all },
      ],
    },
    { title: "About", slug: "about" },
  ],
};
