"use client";

import React from "react";
import type { StallCategoryNode } from "@/lib/stalls/categories";

interface StallSubcategoryStripProps {
  /** The currently expanded main category node (with children.length > 0). */
  node: StallCategoryNode | null;
  /** Currently active category filter string (id, slug, name, or "All"/""). */
  activeFilter: string;
  onSelect: (value: string) => void;
  className?: string;
}

const valFor = (id: string, name: string) =>
  id.startsWith("sample-") || id.startsWith("flat-") ? name : id;

/**
 * Shared inline subcategory row for stall themes. Uses `--stall-*` tokens so it blends into
 * every theme's own palette without hardcoding colors.
 */
export function StallSubcategoryStrip({
  node,
  activeFilter,
  onSelect,
  className = "",
}: StallSubcategoryStripProps) {
  if (!node || node.children.length === 0) return null;

  const active = activeFilter.trim().toLowerCase();
  const isSelected = (id: string, name: string) =>
    Boolean(active) &&
    active !== "all" &&
    (active === id.toLowerCase() || active === name.toLowerCase());

  return (
    <div
      className={`pc-stall-subtabs${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={`${node.name} subcategories`}
    >
      <button
        type="button"
        aria-pressed={isSelected(node.id, node.name)}
        className={`pc-stall-subtab${isSelected(node.id, node.name) ? " is-active" : ""}`}
        onClick={() => onSelect(valFor(node.id, node.name))}
      >
        All {node.name}
      </button>
      {node.children.map((sub) => (
        <button
          key={sub.id}
          type="button"
          aria-pressed={isSelected(sub.id, sub.name)}
          className={`pc-stall-subtab${isSelected(sub.id, sub.name) ? " is-active" : ""}`}
          onClick={() => onSelect(valFor(sub.id, sub.name))}
        >
          {sub.name}
        </button>
      ))}
    </div>
  );
}
