"use client";

import React from "react";

/**
 * Applies Glowing's editorial heading
 * style (serif, sentence case) to section headings inside <main>.
 */
export default function GlowingStyles() {
  return (
    <>
      <style>{`
[data-pc-theme="glowing"] main .pc-heading {
  text-transform: none !important;
  font-weight: 500 !important;
  letter-spacing: -0.01em !important;
}
[data-pc-theme="glowing"] main .group h3.pc-heading {
  font-family: var(--pc-font-body), ui-sans-serif, system-ui !important;
  font-weight: 600 !important;
  letter-spacing: 0 !important;
}
[data-pc-theme="glowing"] main h1.pc-heading { line-height: 1.02 !important; }
/* Product cards: name and price left-aligned under the photo (Diuse mockup polish) */
[data-pc-theme="glowing"] main .group > a > div:last-child { align-items: flex-start !important; text-align: left !important; padding-left: 0 !important; padding-right: 0 !important; margin-top: 1rem !important; }
[data-pc-theme="glowing"] main .group > a > div:last-child > div { justify-content: flex-start !important; }
[data-pc-theme="glowing"] main .group p { font-weight: 400 !important; }
[data-pc-theme="glowing"] main h2.pc-heading { font-size: clamp(28px, 3.4vw, 50px) !important; }
[data-pc-theme="glowing"] main section > div:first-child > div > a[href]:not([class*="bg-"]) { text-transform: none !important; letter-spacing: 0 !important; font-size: 13px !important; }
@media (max-width: 767px) {
  [data-pc-theme="glowing"] header a,
  [data-pc-theme="glowing"] footer a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
  [data-pc-theme="glowing"] footer a:has(> svg) { justify-content: center; min-width: 44px; }
}
`}</style>
    </>
  );
}
