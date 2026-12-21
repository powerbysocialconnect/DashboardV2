/**
 * "What are you selling?" on Add item. A preset only chooses which fields show and which one-tap
 * options are offered. It never fills anything in for the seller.
 */
export const STALL_ITEM_PRESETS = ["clothing", "shoes", "electronics", "custom"] as const;
export type StallItemPreset = (typeof STALL_ITEM_PRESETS)[number];

export interface StallQuickSet {
  label: string;
  values: string[];
}

export interface StallPresetAxis {
  /** The option name buyers see. */
  name: string;
  sets: StallQuickSet[];
}

export interface StallPresetConfig {
  label: string;
  hint: string;
  /** Category offered when the stall has none by this name. Null for Custom. */
  category: string | null;
  /** Label of the single size field for an item without variants. */
  sizeLabel: string;
  /** Short facts shown on the item page. */
  facts: string[];
  /** The switch that opens the options. */
  multiLabel: string;
  /** Options offered for variants, in order. */
  axes: StallPresetAxis[];
}

const COLOURS: StallQuickSet = {
  label: "Colours",
  values: ["Black", "White", "Grey", "Cream", "Brown", "Navy", "Blue", "Green", "Red", "Pink"],
};

/** UK 3 to 12 in half sizes. */
const SHOE_SIZES = Array.from({ length: 19 }, (_, i) => `UK ${3 + i / 2}`);

export const STALL_PRESET_CONFIG: Record<StallItemPreset, StallPresetConfig> = {
  clothing: {
    label: "Clothing",
    hint: "Condition, colours, sizes",
    category: "Clothing",
    sizeLabel: "Size",
    facts: ["Colour"],
    multiLabel: "Comes in more than one colour or size",
    axes: [
      { name: "Colour", sets: [COLOURS] },
      {
        name: "Size",
        sets: [
          { label: "UK 6 to 18", values: ["UK 6", "UK 8", "UK 10", "UK 12", "UK 14", "UK 16", "UK 18"] },
          { label: "XS to XXL", values: ["XS", "S", "M", "L", "XL", "XXL"] },
        ],
      },
    ],
  },
  shoes: {
    label: "Shoes",
    hint: "Condition, colours, shoe sizes",
    category: "Shoes",
    sizeLabel: "Shoe size",
    facts: ["Colour"],
    multiLabel: "Comes in more than one colour or size",
    axes: [
      { name: "Colour", sets: [COLOURS] },
      { name: "Shoe size", sets: [{ label: "UK 3 to 12", values: SHOE_SIZES }] },
    ],
  },
  electronics: {
    label: "Electronics",
    hint: "Brand, model, storage",
    category: "Electronics",
    sizeLabel: "Storage",
    facts: ["Brand", "Model", "Colour"],
    multiLabel: "Comes in more than one colour or storage size",
    axes: [
      { name: "Colour", sets: [{ label: "Colours", values: ["Black", "White", "Silver", "Grey", "Gold", "Blue"] }] },
      { name: "Storage", sets: [{ label: "64GB to 1TB", values: ["64GB", "128GB", "256GB", "512GB", "1TB"] }] },
    ],
  },
  custom: {
    label: "Custom",
    hint: "Name your own options",
    category: null,
    sizeLabel: "Size",
    facts: [],
    multiLabel: "Comes in more than one version",
    axes: [],
  },
};

export function readStallPreset(value: unknown): StallItemPreset | null {
  return (STALL_ITEM_PRESETS as readonly unknown[]).includes(value) ? (value as StallItemPreset) : null;
}

export interface StallItemFact {
  label: string;
  value: string;
}

export const MAX_ITEM_FACTS = 8;

/** Reads products.item_facts, or what the form sent. Empty values are left out. */
export function readStallItemFacts(value: unknown): StallItemFact[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const facts: StallItemFact[] = [];
  for (const raw of value as Array<{ label?: unknown; value?: unknown } | null>) {
    const label = typeof raw?.label === "string" ? raw.label.trim().slice(0, 40) : "";
    const fact = typeof raw?.value === "string" ? raw.value.trim().slice(0, 80) : "";
    if (!label || !fact || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    facts.push({ label, value: fact });
  }
  return facts.slice(0, MAX_ITEM_FACTS);
}

/** The label of the single size: Storage for electronics, Shoe size for shoes, otherwise Size. */
export function stallSizeLabel(preset: unknown): string {
  const known = readStallPreset(preset);
  return known ? STALL_PRESET_CONFIG[known].sizeLabel : "Size";
}

/** The seller's main category that matches this preset, by name. */
export function matchPresetCategory<T extends { name: string }>(preset: StallItemPreset, categories: readonly T[]): T | null {
  const wanted = STALL_PRESET_CONFIG[preset].category?.toLowerCase();
  return wanted ? categories.find((c) => c.name.trim().toLowerCase() === wanted) ?? null : null;
}
