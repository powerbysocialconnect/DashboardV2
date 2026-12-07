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
@media (max-width: 767px) {
  [data-pc-theme="glowing"] header a,
  [data-pc-theme="glowing"] footer a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
  [data-pc-theme="glowing"] footer a:has(> svg) { justify-content: center; min-width: 44px; }
}
`}</style>
    </>
  );
}
