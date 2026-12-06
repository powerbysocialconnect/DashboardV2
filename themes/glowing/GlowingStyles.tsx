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
 * Loads the merchant-selected token fonts and applies Glowing's editorial heading
 * style (serif, sentence case) to section headings inside <main>.
 */
export default function GlowingStyles() {
  const { tokens } = useStorefront();
  const href = fontsHref([tokens.headingFont, tokens.bodyFont]);
  return (
    <>
      {href && <link rel="stylesheet" href={href} precedence="default" />}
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
`}</style>
    </>
  );
}
