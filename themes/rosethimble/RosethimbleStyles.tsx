"use client";

import React from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";

/** Google Fonts stylesheet URL for the two token fonts (no-op for unsafe names). */
function fontsHref(fonts: string[]): string | null {
  const families = Array.from(new Set(fonts.map((f) => f.trim())))
    .filter((f) => /^[A-Za-z0-9 ]+$/.test(f))
    .map((f) => `family=${f.replace(/ /g, "+")}:wght@400;500;600;700`);
  return families.length
    ? `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`
    : null;
}

/**
 * Loads the merchant-selected token fonts and applies Rosethimble's italic serif heading
 * style (sentence case).
 */
export default function RosethimbleStyles() {
  const { tokens } = useStorefront();
  const href = fontsHref([tokens.headingFont, tokens.bodyFont]);
  return (
    <>
      {href && <link rel="stylesheet" href={href} precedence="default" />}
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
[data-pc-theme="rosethimble"] header span.pc-heading { font-size: clamp(28px, 3vw, 35px) !important; }
`}</style>
    </>
  );
}
