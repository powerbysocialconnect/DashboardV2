/**
 * Pure category & subcategory helpers for stalls. Reuses the existing `public.categories`
 * table (`parent_id` + `parent_name` trigger), with max depth 2: main category > subcategory.
 */

export interface StallCategoryRow {
  id: string;
  name: string;
  slug?: string | null;
  parent_id?: string | null;
  parent_name?: string | null;
  sort_order?: number | null;
  active?: boolean | null;
}

export interface StallCategoryChild {
  id: string;
  name: string;
  slug: string;
  parentId: string;
  sortOrder: number;
}

export interface StallCategoryNode {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  children: StallCategoryChild[];
}

export const MAX_STALL_CATEGORY_NAME = 40;

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ord = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/**
 * Sample category tree used in previews and fresh/sample stalls so the dropdown works out of the box.
 */
export const SAMPLE_STALL_CATEGORIES: StallCategoryNode[] = [
  {
    id: "sample-dresses",
    name: "Dresses",
    slug: "dresses",
    sortOrder: 1,
    children: [
      { id: "sample-mini-dresses", name: "Mini Dresses", slug: "mini-dresses", parentId: "sample-dresses", sortOrder: 1 },
      { id: "sample-midi-dresses", name: "Midi Dresses", slug: "midi-dresses", parentId: "sample-dresses", sortOrder: 2 },
      { id: "sample-maxi-dresses", name: "Maxi Dresses", slug: "maxi-dresses", parentId: "sample-dresses", sortOrder: 3 },
      { id: "sample-occasion-dresses", name: "Occasion Dresses", slug: "occasion-dresses", parentId: "sample-dresses", sortOrder: 4 },
    ],
  },
  { id: "sample-sets", name: "Sets", slug: "sets", sortOrder: 2, children: [] },
  { id: "sample-tops", name: "Tops", slug: "tops", sortOrder: 3, children: [] },
  { id: "sample-outerwear", name: "Outerwear", slug: "outerwear", sortOrder: 4, children: [] },
  { id: "sample-accessories", name: "Accessories", slug: "accessories", sortOrder: 5, children: [] },
];

/** Builds a sorted 2-level tree from flat `categories` rows. Orphan children are promoted to top level. */
export function buildStallCategoryTree(rows: readonly StallCategoryRow[]): StallCategoryNode[] {
  const active = rows.filter((r) => r && r.active !== false && str(r.id) && str(r.name));
  const sorted = [...active].sort((a, b) => {
    const oa = ord(a.sort_order, 999);
    const ob = ord(b.sort_order, 999);
    if (oa !== ob) return oa - ob;
    return str(a.name).localeCompare(str(b.name));
  });

  const ids = new Set(sorted.map((r) => str(r.id)));
  const nodes = new Map<string, StallCategoryNode>();
  const childrenByParent = new Map<string, StallCategoryChild[]>();

  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    const id = str(r.id);
    const name = str(r.name);
    const slug = str(r.slug) || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const parentId = str(r.parent_id);
    const sortOrder = ord(r.sort_order, i + 1);

    if (parentId && ids.has(parentId)) {
      const list = childrenByParent.get(parentId) ?? [];
      list.push({ id, name, slug, parentId, sortOrder });
      childrenByParent.set(parentId, list);
    } else {
      nodes.set(id, { id, name, slug, sortOrder, children: [] });
    }
  }

  for (const [parentId, kids] of childrenByParent.entries()) {
    const parent = nodes.get(parentId);
    if (parent) {
      parent.children = kids.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    } else {
      // Parent was itself a child (depth > 2); promote safely to top level.
      for (const k of kids) {
        nodes.set(k.id, { id: k.id, name: k.name, slug: k.slug, sortOrder: k.sortOrder, children: [] });
      }
    }
  }

  return [...nodes.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/**
 * Matches a stall item against the active category filter (either a category id or name).
 * - Empty filter / "all" matches everything.
 * - Picking a main category matches items in that main category OR any of its subcategories.
 * - Picking a subcategory matches only items in that subcategory.
 */
export function stallItemMatchesCategoryFilter(
  item: { category?: string | null; categoryId?: string | null },
  filter: string,
  tree: readonly StallCategoryNode[]
): boolean {
  const f = str(filter).toLowerCase();
  if (!f || f === "all") return true;

  const itemCatId = str(item.categoryId).toLowerCase();
  const itemCatName = str(item.category).toLowerCase();

  // Check if filter matches a main category (by id, slug, or name).
  const main = tree.find(
    (n) => n.id.toLowerCase() === f || n.slug.toLowerCase() === f || n.name.toLowerCase() === f
  );
  if (main) {
    const allowedIds = new Set([main.id.toLowerCase(), ...main.children.map((c) => c.id.toLowerCase())]);
    const allowedNames = new Set([main.name.toLowerCase(), ...main.children.map((c) => c.name.toLowerCase())]);
    if (itemCatId && allowedIds.has(itemCatId)) return true;
    if (itemCatName && allowedNames.has(itemCatName)) return true;
    return false;
  }

  // Check if filter matches a subcategory (by id, slug, or name).
  for (const node of tree) {
    const child = node.children.find(
      (c) => c.id.toLowerCase() === f || c.slug.toLowerCase() === f || c.name.toLowerCase() === f
    );
    if (child) {
      if (itemCatId && itemCatId === child.id.toLowerCase()) return true;
      if (itemCatName && itemCatName === child.name.toLowerCase()) return true;
      return false;
    }
  }

  // Flat legacy fallback (substring or exact name match).
  return itemCatName === f || itemCatId === f;
}

/**
 * Fitting sample subcategory examples per stall theme so every preview and fresh stall
 * shows realistic `Main > Sub` menus out of the box.
 */
export const SAMPLE_SUBCATEGORIES_BY_THEME: Record<string, { main: string; subs: string[] }> = {
  "la-famous-boutique": { main: "Dresses", subs: ["Mini Dresses", "Midi Dresses", "Maxi Dresses", "Occasion Dresses"] },
  "bubblegum-pop": { main: "Jewellery", subs: ["Hoops", "Rings", "Statement Earrings"] },
  "editorial-lookbook": { main: "Outerwear", subs: ["Field Jackets"] },
  "foil-pop": { main: "Accessories", subs: ["Sunglasses", "Hair Clips", "Rings"] },
  "half-frame": { main: "Cameras", subs: ["Compacts", "Point & Shoot"] },
  "kicks-vault": { main: "Runners", subs: ["Track", "Everyday"] },
  "mochi-cat": { main: "Charms", subs: ["Charm Sets", "Key Charms"] },
  "noir-editorial": { main: "Dresses", subs: ["Midi Dresses"] },
  "poppy-pink": { main: "Dried flowers", subs: ["Stems", "Posies", "Wreaths"] },
  "replay-rack": { main: "Tops", subs: ["Football shirts", "Tees"] },
  "rose-reverie": { main: "Accessories", subs: ["Bags", "Shoes", "Jewellery"] },
  "sneaker-flare": { main: "Running", subs: ["Road", "Trail"] },
  "static-fm": { main: "Extras", subs: ["Totes", "Caps"] },
  "still-kiln": { main: "Tableware", subs: ["Mugs", "Bowls", "Plates", "Cups"] },
  "velvet-blush": { main: "Accessories", subs: ["Bags", "Jewellery", "Scarves"] },
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "category";

/**
 * Shared helper for all stall themes:
 * - Real stall with DB categories (`parent_id` rows): returns that exact 2-level tree.
 * - Sample/preview stall (no real DB tree): builds a fitting `Main > Sub` example tree for `themeCode`.
 * - Live stall with flat category names only: returns flat nodes.
 */
export function buildStallThemeCategoryTree(options: {
  dbCategories?: readonly StallCategoryRow[] | null;
  flatNames?: readonly string[];
  themeCode?: string;
  isSample?: boolean;
}): StallCategoryNode[] {
  const { dbCategories = [], flatNames = [], themeCode, isSample = false } = options;

  if (!isSample && dbCategories && dbCategories.length > 0) {
    const built = buildStallCategoryTree(dbCategories);
    if (built.length > 0) return built;
  }

  const names = [...new Set(flatNames.map(str).filter(Boolean))];
  const themeSample = themeCode ? SAMPLE_SUBCATEGORIES_BY_THEME[themeCode] : undefined;

  if (isSample) {
    const seed = names.length > 0 ? names : themeSample ? [themeSample.main] : [];
    const out: StallCategoryNode[] = seed.map((name, i) => ({
      id: `sample-${slugify(name)}`,
      name,
      slug: slugify(name),
      sortOrder: i + 1,
      children: [],
    }));
    if (themeSample) {
      let target = out.find((n) => n.name.toLowerCase() === themeSample.main.toLowerCase());
      if (!target) {
        target = {
          id: `sample-${slugify(themeSample.main)}`,
          name: themeSample.main,
          slug: slugify(themeSample.main),
          sortOrder: 0,
          children: [],
        };
        out.unshift(target);
      }
      target.children = themeSample.subs.map((sub, idx) => ({
        id: `sample-${slugify(sub)}`,
        name: sub,
        slug: slugify(sub),
        parentId: target!.id,
        sortOrder: idx + 1,
      }));
    }
    return out;
  }

  return names.map((name, i) => ({
    id: `flat-${slugify(name)}`,
    name,
    slug: slugify(name),
    sortOrder: i + 1,
    children: [],
  }));
}

/**
 * On sample/preview stalls whose cards don't already carry subcategory names,
 * round-robin assigns them across the main category's sample subcategories so
 * every subcategory filter shows at least one matching item out of the box.
 */
export function assignSampleSubcategories<T extends { category: string }>(
  cards: readonly T[],
  tree: readonly StallCategoryNode[]
): T[] {
  const mainWithKids = tree.find((n) => n.children.length > 0);
  if (!mainWithKids) return [...cards];

  const mainName = mainWithKids.name.toLowerCase();
  const kidNames = mainWithKids.children.map((c) => c.name);
  const kidSet = new Set(kidNames.map((n) => n.toLowerCase()));
  const alreadyTagged = cards.some((c) => kidSet.has(str(c.category).toLowerCase()));
  if (alreadyTagged) return [...cards];

  let idx = 0;
  return cards.map((card) => {
    if (str(card.category).toLowerCase() === mainName) {
      const subName = kidNames[idx % kidNames.length];
      idx++;
      return { ...card, category: subName };
    }
    return card;
  });
}

/** Given a product's current `categoryId` (or name) and the tree, returns `{ mainId, subId }`. */
export function splitCategorySelection(
  categoryId: string | null | undefined,
  categoryName: string | null | undefined,
  tree: readonly StallCategoryNode[]
): { mainId: string; subId: string } {
  const id = str(categoryId);
  const name = str(categoryName).toLowerCase();

  if (id) {
    for (const node of tree) {
      if (node.id === id) return { mainId: node.id, subId: "" };
      const child = node.children.find((c) => c.id === id);
      if (child) return { mainId: node.id, subId: child.id };
    }
  }
  if (name) {
    for (const node of tree) {
      if (node.name.toLowerCase() === name) return { mainId: node.id, subId: "" };
      const child = node.children.find((c) => c.name.toLowerCase() === name);
      if (child) return { mainId: node.id, subId: child.id };
    }
  }
  return { mainId: "", subId: "" };
}

/**
 * Resolves the label and recovery link for an empty category/subcategory filter state.
 * When a subcategory is empty, offers "Show all <Parent>" pointing back at its parent.
 */
export function resolveStallEmptyFilter(
  filter: string,
  tree: readonly StallCategoryNode[]
): { label: string; resetLabel: string; resetValue: string } {
  const raw = str(filter);
  const f = raw.toLowerCase();
  if (!f || f === "all") {
    return { label: "this stall", resetLabel: "Show all items", resetValue: "" };
  }
  for (const node of tree) {
    if (node.id.toLowerCase() === f || node.slug.toLowerCase() === f || node.name.toLowerCase() === f) {
      return { label: node.name, resetLabel: "Show all items", resetValue: "" };
    }
    const child = node.children.find(
      (c) => c.id.toLowerCase() === f || c.slug.toLowerCase() === f || c.name.toLowerCase() === f
    );
    if (child) {
      const parentVal = node.id.startsWith("sample-") || node.id.startsWith("flat-") ? node.name : node.id;
      return { label: child.name, resetLabel: `Show all ${node.name}`, resetValue: parentVal };
    }
  }
  return { label: raw, resetLabel: "Show all items", resetValue: "" };
}
