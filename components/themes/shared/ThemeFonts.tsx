"use client";

import React from "react";
import { useStorefront } from "./ThemeFrame";

const SYSTEM_FONTS = new Set([
  "arial",
  "helvetica",
  "georgia",
  "times new roman",
  "system-ui",
  "sans-serif",
  "serif",
  "monospace",
]);

/** Builds a Google Fonts URL for the given family names (system fonts are skipped). */
export function googleFontsHref(families: string[], weights = "400;500;700"): string | null {
  const unique = Array.from(
    new Set(
      families
        .map((f) => String(f || "").split(",")[0].replace(/["']/g, "").trim())
        .filter((f) => f && !SYSTEM_FONTS.has(f.toLowerCase()))
    )
  );
  if (unique.length === 0) return null;
  const params = unique
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@${weights}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${params}&display=swap`;
}

/**
 * Loads the store's heading and body font tokens from Google Fonts so the
 * editable font tokens show on the storefront. Render inside <ThemeFrame>.
 */
export function ThemeFonts({ weights }: { weights?: string }) {
  const { tokens } = useStorefront();
  const href = googleFontsHref([tokens.headingFont, tokens.bodyFont], weights);
  if (!href) return null;
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="stylesheet" href={href} />
    </>
  );
}
