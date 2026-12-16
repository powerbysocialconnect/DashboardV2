import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/lucintric";
const SIZES = ["XS", "S", "M", "L", "XL"];

/** Size options, so the demo product page asks for a size before adding. */
function sized(key: string, price: number) {
  const values = SIZES.map((value) => ({ id: `ov-${key}-${value}`, value }));
  return {
    product_option_groups: [{ id: `og-${key}-size`, name: "Size", position: 0, product_option_values: values }],
    product_variants: values.map((size, i) => ({
      id: `var-${key}-${i}`,
      sku: `DEMO-${key}-${size.value}`,
      price,
      compare_at_price: null,
      stock: 5,
      active: true,
      is_default: i === 2,
      product_variant_options: [{ option_value_id: size.id, product_option_values: { ...size, option_group_id: `og-${key}-size` } }],
    })),
  };
}

/** The first five fill "Shop the Range". */
const items: Array<{ slug: string; name: string; price: number; image: string; gallery?: string[]; oneSize?: boolean }> = [
  { slug: "form-cycle-short", name: "Form Cycle Short", price: 50, image: "range-cycle-short", gallery: ["cycle-short", "look-cycle-short"] },
  { slug: "axis-crossback-bra", name: "Axis Crossback Bra", price: 32.95, image: "range-axis-bra", gallery: ["axis-front", "axis-side", "axis-back", "axis-strap"] },
  { slug: "form-legging", name: "Form Legging", price: 46.95, image: "range-form-legging", gallery: ["form-legging", "look-form-legging"] },
  { slug: "fold-studio-crop", name: "Fold Studio Crop", price: 40, image: "range-fold-crop", gallery: ["fold-crop"] },
  { slug: "line-unitard", name: "Line Unitard", price: 58, image: "range-line-unitard", gallery: ["line-unitard"] },
  { slug: "studio-set", name: "Studio Set", price: 78, image: "studio-set" },
  { slug: "crew-socks", name: "Studio Crew Socks", price: 12, image: "crew-socks", oneSize: true },
  { slug: "training-loop", name: "Training Loop", price: 10, image: "training-loop", oneSize: true },
];

const all = "/collections/all";

/** Demo data for `?showcase=1`: the approved design's menu and products. */
export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "LUCINTRIC",
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    image: `${IMG}/${item.gallery?.[0] ?? item.image}.webp`,
    gallery: (item.gallery ?? []).slice(1).map((file) => `${IMG}/${file}.webp`),
    description: "A sample product description. Yours comes from Dashboard > Products.",
    extra: {
      ...(item.oneSize ? {} : sized(item.slug, item.price)),
      range_image: `${IMG}/${item.image}.webp`,
    },
  })),
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "Activewear redefined",
        content: "Lucintric makes studio clothing with clean lines and considered fits.",
        image_url: `${IMG}/editorial.webp`,
        image_alt: "Two women in studio layers walking down a stone hall",
        image_position: "left",
        ctaLabel: "Shop the collection",
        ctaLink: all,
      },
    ],
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "Get in touch" }],
  },
  socialLinks: { instagram: "https://www.instagram.com/" },
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    { title: "About", slug: "about" },
    {
      title: "Shop",
      slug: "",
      href: all,
      children: ["New In", "Tops", "Bottoms", "Matching Sets", "Accessories", "View All"].map((title) => ({ title, slug: "", href: all })),
    },
    { title: "Contact", slug: "contact" },
  ],
};
