"use client";

/**
 * A section heading that knows its place on an owner's page. Where a theme asks for one title
 * per page (REPVALE), the first shown heading is the h1 and every other part is an h2. Everywhere
 * else (other themes, every home page) each heading keeps its own level.
 */
import React, { createContext, useContext } from "react";

type Level = "h1" | "h2";

/** null: not inside a page's parts. */
const PageTitleContext = createContext<boolean | null>(null);
export const PageTitleProvider = PageTitleContext.Provider;

export function usePageHeadingLevel(own: Level = "h2"): Level {
  const isTitle = useContext(PageTitleContext);
  if (isTitle === null) return own;
  return isTitle ? "h1" : "h2";
}

export function PageHeading({ as = "h2", ...props }: React.HTMLAttributes<HTMLHeadingElement> & { as?: Level }) {
  const Tag = usePageHeadingLevel(as);
  return <Tag {...props} />;
}
