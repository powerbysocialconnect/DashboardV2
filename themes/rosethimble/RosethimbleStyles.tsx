"use client";

import React from "react";

/**
 * Applies Rosethimble's italic serif heading
 * style (sentence case).
 */
export default function RosethimbleStyles() {
  return (
    <>
      <style>{`
[data-pc-theme="rosethimble"] .pc-heading {
  text-transform: none !important;
  font-weight: 400 !important;
  font-style: italic !important;
  letter-spacing: 0 !important;
}
[data-pc-theme="rosethimble"] > :first-child *,
[data-pc-theme="rosethimble"] main [class*="uppercase"],
[data-pc-theme="rosethimble"] header *,
[data-pc-theme="rosethimble"] footer *,
[data-pc-theme="rosethimble"] aside *,
[data-pc-theme="rosethimble"] main a[data-pc-button],
[data-pc-theme="rosethimble"] main button[type="submit"] {
  text-transform: none !important;
  letter-spacing: normal !important;
}
[data-pc-theme="rosethimble"] header nav a,
[data-pc-theme="rosethimble"] header button { font-size: 15px !important; }
[data-pc-theme="rosethimble"] main a[data-pc-button],
[data-pc-theme="rosethimble"] main button[type="submit"] { font-size: 15px !important; font-weight: 600 !important; }
[data-pc-theme="rosethimble"] main .group h3.pc-heading {
  font-family: var(--pc-font-body), ui-sans-serif, system-ui !important;
  font-style: normal !important;
  font-weight: 500 !important;
}
[data-pc-theme="rosethimble"] header span.pc-heading { font-size: clamp(22px, 3vw, 35px) !important; letter-spacing: 0 !important; }
@media (max-width: 767px) {
  [data-pc-theme="rosethimble"] header span.pc-heading { font-size: 18px !important; }
  [data-pc-theme="rosethimble"] header span.pc-heading[data-long] { font-size: 14px !important; }
  [data-pc-theme="rosethimble"] header a:not(.hidden),
  [data-pc-theme="rosethimble"] footer a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
  [data-pc-theme="rosethimble"] footer a:has(> svg) { justify-content: center; min-width: 44px; }
}
`}</style>
    </>
  );
}
