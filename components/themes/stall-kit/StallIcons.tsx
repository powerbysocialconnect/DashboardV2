/**
 * PixeoCommerce Stalls — Original SVG Icon Families (Stamp, Signal, Gel)
 * Bundled from Iris's approved asset pack (stalls-mockups/02-customisation, 03-item-page, 04-cart-drawer).
 */
"use client";

import React from "react";

export type StallIconSet = "stamp" | "signal" | "gel";
export type StallIconName = "back" | "cart" | "close" | "copy-link" | "download" | "info" | "location" | "lock" | "message" | "minus" | "offer" | "pin" | "plus" | "qr" | "remove" | "report" | "share" | "sold";

const ICON_PATHS: Record<StallIconSet, Record<StallIconName, string>> = {
  "stamp": {
    "cart": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M2 3h4l1 3h15l-3 10H6L4 6H2z M9 18a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm8 0a2 2 0 1 0 0 4 2 2 0 1 0 0-4z\"/>",
    "copy-link": "<path fill=\"currentColor\" transform=\"rotate(-42 12 12)\" d=\"M10 6.8H6.2a5.2 5.2 0 0 0 0 10.4H10v-3H6.2a2.2 2.2 0 0 1 0-4.4H10z M14 6.8h3.8a5.2 5.2 0 0 1 0 10.4H14v-3h3.8a2.2 2.2 0 0 0 0-4.4H14z M8 10.5h8v3H8z\"/>",
    "download": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M10 2h4v8h4l-6 7-6-7h4z M2 15h3v4h14v-4h3v7H2z\"/>",
    "location": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M12 2a8 8 0 0 1 8 8c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 8-8zm0 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6z\"/>",
    "message": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M4 4h16l2 2v9l-2 2H10l-5 4v-4H4l-2-2V6zm2 5v2h12V9zm0 4v2h7v-2z\"/>",
    "pin": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M8 3h8v6l4 5v2h-7v5l-1 2-1-2v-5H4v-2l4-5z\"/>",
    "qr": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M2 2h8v8H2zm2 2v4h4V4z M14 2h8v8h-8zm2 2v4h4V4z M2 14h8v8H2zm2 2v4h4v-4z M14 14h4v4h4v4h-8z M20 13h2v3h-2z\"/>",
    "report": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M4 2h3v20H4z M8 4h13l-3 5 3 5H8zm3 2v4h2V6zm0 5v1h2v-1z\"/>",
    "share": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M12 2l6 6h-4v7h-4V8H6z M3 12h3v7h12v-7h3v10H3z\"/>",
    "sold": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M2 4h12l8 8v2l-8 8h-2L2 12zm5 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm2 8 3 3 5-5-1.5-1.5-3.5 3.5-1.5-1.5z\"/>",
    "back": "<path fill=\"currentColor\" d=\"m10 2 3 3-5 5h13v4H8l5 5-3 3L0 12z\"/>",
    "info": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M12 2 22 12 12 22 2 12zm-1 5v2h2V7zm0 4v6h2v-6z\"/>",
    "offer": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M2 4h12l8 8v2l-8 8h-2L2 12zm5 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm5 5v2h6v-2z\"/>",
    "close": "<path fill=\"currentColor\" d=\"m5 2 7 7 7-7 3 3-7 7 7 7-3 3-7-7-7 7-3-3 7-7-7-7z\"/>",
    "lock": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M6 9V7a6 6 0 1 1 12 0v2h2v13H4V9zm3 0h6V7a3 3 0 1 0-6 0zm2 4v5h2v-5z\"/>",
    "remove": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M8 3h8l1 3h4v3H3V6h4zm-3 7h14l-1 11H6zm4 2v6h2v-6zm4 0v6h2v-6z\"/>",
    "minus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "plus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8m-4-4v8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>"
  },
  "signal": {
    "cart": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M2 4h3l2 11h12l2-8H6 M8 20h1m8 0h1\"/>",
    "copy-link": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M10 8l3-3a4 4 0 0 1 6 6l-3 3 M14 16l-3 3a4 4 0 0 1-6-6l3-3 M9 15l6-6\"/>",
    "download": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M12 3v12m-4-4 4 4 4-4 M4 16v5h16v-5\"/>",
    "location": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M12 21C9 17 5 14 5 10a7 7 0 0 1 14 0c0 4-4 7-7 11z M12 8v4m-2-2h4\"/>",
    "message": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M3 4h18v12H10l-5 4v-4H3z M7 9h10m-10 3h6\"/>",
    "pin": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M9 4h6v5l3 4v2H6v-2l3-4z M12 15v6\"/>",
    "qr": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h3v3h3v3h-6z\"/>",
    "report": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M5 21V4h13l-2 4 2 4H5 M10 7h2\"/>",
    "share": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M5 13v7h14v-7 M12 15V3m-4 4 4-4 4 4\"/>",
    "sold": "<path fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.55\" stroke-linejoin=\"bevel\" stroke-linecap=\"square\" d=\"M3 5h10l8 8-8 8-10-10z M7 9h.1 M10 14l2 2 4-4\"/>",
    "back": "<path fill=\"currentColor\" opacity=\".24\" d=\"m11 4-8 8 8 8z\"/><path d=\"m10 6-6 6 6 6m-5-6h15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "info": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".24\"/><path d=\"M12 11v5m0-8h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "offer": "<path fill=\"currentColor\" opacity=\".24\" d=\"M3 5h10l8 8-8 8-10-10z\"/><path d=\"M3 5h10l8 8-8 8-10-10z M7 9h.1 M11 14h6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "close": "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"currentColor\" opacity=\".20\"/><path d=\"m8 8 8 8m0-8-8 8\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
    "lock": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M6 9V7a6 6 0 1 1 12 0v2h2v13H4V9zm3 0h6V7a3 3 0 1 0-6 0zm2 4v5h2v-5z\"/>",
    "remove": "<path d=\"M6 8h12l-1 12H7z\" fill=\"currentColor\" opacity=\".23\"/><path d=\"M4 8h16m-11-1V5h6v2m-9 1 1 12h10l1-12m-8 3v5m4-5v5\" stroke=\"currentColor\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "minus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "plus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8m-4-4v8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>"
  },
  "gel": {
    "cart": "<path fill=\"currentColor\" opacity=\".24\" d=\"M7 7h14l-2 8H7z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M2 4h3l2 11h12l2-8H6 M8 20h1m8 0h1\"/>",
    "copy-link": "<path fill=\"currentColor\" opacity=\".24\" d=\"M9 15l6-6\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M10 8l3-3a4 4 0 0 1 6 6l-3 3 M14 16l-3 3a4 4 0 0 1-6-6l3-3 M9 15l6-6\"/>",
    "download": "<path fill=\"currentColor\" opacity=\".24\" d=\"M4 16h16v5H4z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M12 3v12m-4-4 4 4 4-4 M4 16v5h16v-5\"/>",
    "location": "<path fill=\"currentColor\" opacity=\".24\" d=\"M12 21C9 17 5 14 5 10a7 7 0 0 1 14 0c0 4-4 7-7 11z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M12 21C9 17 5 14 5 10a7 7 0 0 1 14 0c0 4-4 7-7 11z M12 8v4m-2-2h4\"/>",
    "message": "<path fill=\"currentColor\" opacity=\".24\" d=\"M3 4h18v12H10l-5 4v-4H3z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M3 4h18v12H10l-5 4v-4H3z M7 9h10m-10 3h6\"/>",
    "pin": "<path fill=\"currentColor\" opacity=\".24\" d=\"M9 4h6v5l3 4v2H6v-2l3-4z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M9 4h6v5l3 4v2H6v-2l3-4z M12 15v6\"/>",
    "qr": "<path fill=\"currentColor\" opacity=\".24\" d=\"M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h3v3h3v3h-6z\"/>",
    "report": "<path fill=\"currentColor\" opacity=\".24\" d=\"M5 4h13l-2 4 2 4H5z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M5 21V4h13l-2 4 2 4H5 M10 7h2\"/>",
    "share": "<path fill=\"currentColor\" opacity=\".24\" d=\"M5 13h14v7H5z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M5 13v7h14v-7 M12 15V3m-4 4 4-4 4 4\"/>",
    "sold": "<path fill=\"currentColor\" opacity=\".24\" d=\"M3 5h10l8 8-8 8-10-10z\"/><path fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M3 5h10l8 8-8 8-10-10z M7 9h.1 M10 14l2 2 4-4\"/>",
    "back": "<path fill=\"currentColor\" opacity=\".24\" d=\"m11 4-8 8 8 8z\"/><path d=\"m10 6-6 6 6 6m-5-6h15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "info": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".24\"/><path d=\"M12 11v5m0-8h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "offer": "<path fill=\"currentColor\" opacity=\".24\" d=\"M3 5h10l8 8-8 8-10-10z\"/><path d=\"M3 5h10l8 8-8 8-10-10z M7 9h.1 M11 14h6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "close": "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"currentColor\" opacity=\".20\"/><path d=\"m8 8 8 8m0-8-8 8\" stroke=\"currentColor\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/>",
    "minus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "plus": "<circle cx=\"12\" cy=\"12\" r=\"9\" fill=\"currentColor\" opacity=\".20\"/><path d=\"M8 12h8m-4-4v8\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    "remove": "<path d=\"M6 8h12l-1 12H7z\" fill=\"currentColor\" opacity=\".23\"/><path d=\"M4 8h16m-11-1V5h6v2m-9 1 1 12h10l1-12m-8 3v5m4-5v5\" stroke=\"currentColor\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    "lock": "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M6 9V7a6 6 0 1 1 12 0v2h2v13H4V9zm3 0h6V7a3 3 0 1 0-6 0zm2 4v5h2v-5z\"/>"
  }
};

export function StallIcon({
  set = "stamp",
  name,
  className,
}: {
  set?: StallIconSet;
  name: StallIconName;
  className?: string;
}) {
  const family = ICON_PATHS[set] ?? ICON_PATHS.stamp;
  const inner = family[name] ?? ICON_PATHS.stamp[name] ?? "";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}

/** Stall awning emblem used in the top masthead. */
export function StallBrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M2 7h20l-2 6h-3v7H7v-7H4zm7 7v4h6v-4z" fillRule="evenodd" />
      <path d="M5 3h14v2H5z" />
    </svg>
  );
}

/** Right arrow used on View item CTA. */
export function StallArrowRight({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </svg>
  );
}

/** Play triangle for music embed preview. */
export function StallPlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 4v16l13-8Z" />
    </svg>
  );
}
