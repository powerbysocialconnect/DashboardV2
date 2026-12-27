/**
 * Templates page entries of the two free streetwear themes (names and words by Aria, 17 Dec 2026).
 * The live `templates` rows are added from scripts/sql/streetwear-templates.sql at release.
 */
export const STREETWEAR_TEMPLATES = [
  {
    code: "stillblock",
    name: "Stillblock",
    tagline: "Catalogue-first monochrome streetwear storefront with Light and Dark modes.",
    intro: "A stripped-back, grid-first streetwear theme built to put your products front and centre from the very first scroll.",
    tags: ["Streetwear", "Minimalist", "Catalogue-First", "Free"],
  },
  {
    code: "kerbline",
    name: "Kerbline",
    tagline: "Editorial streetwear storefront with electric-lime accents and campaign drops.",
    intro: "A bold, drop-led streetwear theme pairing campaign storytelling with sharp studio product grids and electric-lime accents.",
    tags: ["Streetwear", "Editorial", "Drops", "Free"],
  },
  {
    code: "overprint",
    name: "Overprint",
    tagline: "Loud streetwear storefront with scrolling announcements, drop grids and a quick cart drawer.",
    intro: "Overprint starts with a clean white canvas, then prints over it in solid black ink: outlined headings with an off-register edge, halftone texture and chunky stamped buttons.",
    tags: ["Streetwear", "Apparel", "Drop Store", "Free Theme"],
  },
] as const;
