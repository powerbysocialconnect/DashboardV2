import type { LiveSample } from "./liveStandard";
import { glowingTheme } from "./definition";

const IMG = "/themes/glowing";

/**
 * Demo sample copy. A fresh store shows it like the theme demo; on a live store the
 * claims in it (delivery, returns, dispatch, support) are hidden until the owner types
 * their own text. Product-page trust items come from the definition, so they cannot drift.
 */
export const GLOWING_SAMPLE: LiveSample = {
  announcementTexts: ["Free delivery on qualifying orders"],
  featureItems: [
    { title: "Free delivery", subtitle: "On qualifying orders" },
    { title: "Fast dispatch", subtitle: "Tracked shipping" },
    { title: "Quality checked", subtitle: "Small-batch care" },
    { title: "Dedicated support", subtitle: "Here to help" },
  ],
  socialImages: [1, 2, 3, 4, 5, 6].map((n) => `${IMG}/social-${n}.jpg`),
  bannerSubheadings: [],
  trustRowItems: ((glowingTheme.productPage as any)?.trustRowItems ?? []) as { label: string }[],
  brandStatements: glowingTheme.editableSections
    .filter((s) => s.type === "brand_statement")
    .map((s) => {
      const def = (key: string) => String(s.fields.find((f) => f.key === key)?.defaultValue ?? "");
      return { heading: def("heading"), body: def("body") };
    }),
};
