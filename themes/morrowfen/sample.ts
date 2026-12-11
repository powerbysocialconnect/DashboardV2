import type { LiveSample } from "./liveStandard";

/**
 * Demo sample copy. A fresh store shows it like the theme demo; on a live store the
 * claims in it (delivery, returns, sample product names, sign-up list) are hidden until
 * the owner types their own text.
 */
export const MORROWFEN_SAMPLE: LiveSample = {
  announcementTexts: ["Free delivery on qualifying orders"],
  featureItems: [
    { title: "UK DELIVERY", subtitle: "" },
    { title: "EASY RETURNS", subtitle: "" },
    { title: "SHOP THE COLLECTION", subtitle: "" },
  ],
  socialImages: [],
  bannerSubheadings: ["Start with the Field Day Jacket."],
};

/** Sample footer taglines hidden on live stores. */
export const MORROWFEN_FOOTER_TAGLINES = ["Collection updates\nUnited Kingdom · GBP"];
