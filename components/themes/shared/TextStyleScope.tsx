import React from "react";
import { textStyleScope } from "@/lib/pages/style/textStyle";

/**
 * Applies a part's text fonts and colours (part.text_style). Renders children untouched
 * when the part has no style, so older pages look exactly the same.
 * On a part with its own background (part.look.background, or a button banner), colours step aside and only
 * the fonts apply, so the look's light-on-dark text stays readable.
 */
export function TextStyleScope({ section, children }: { section: Record<string, any>; children: React.ReactNode }) {
  const bg = section?.look?.background;
  // A button banner sits on the brand colour, so theme text colours could vanish on it.
  const hasOwnBackground =
    section?.type === "cta_banner" || (typeof bg === "string" && bg !== "" && bg !== "none");
  const scope = textStyleScope(section?.text_style, { colours: !hasOwnBackground });
  if (!scope) return <>{children}</>;
  return (
    <div {...scope.attrs} style={scope.vars as React.CSSProperties}>
      {scope.fontsHref && <link rel="stylesheet" href={scope.fontsHref} precedence="default" />}
      {children}
    </div>
  );
}
