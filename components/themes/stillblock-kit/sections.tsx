import React from "react";
import type { KitSection } from "@/components/themes/shop-kit/shared";
import { HomeCatalogue } from "./Catalogue";

/** The one block Stillblock adds to the kit. */
export function renderStillblockSection(section: KitSection): React.ReactNode {
  switch (section.type) {
    case "catalog_grid":
      return <HomeCatalogue />;
    // Words only: the search window (streetwear-kit/InstantSearch) draws it.
    case "search_overlay":
      return null;
    default:
      return null;
  }
}
