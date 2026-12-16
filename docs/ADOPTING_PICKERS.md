# Adopting Editor Category & Product Pickers

Themes should let shop owners attach real categories and products from their Dashboard instead of typing `/collections/...` URLs by hand. All picker UI, inline creation, and missing-item rules live in the shared kit so switching a theme is a small schema + resolver swap with **no data migration** for existing stores.

## Available field types

| Field type | Stored value | Editor UI |
| --- | --- | --- |
| `category_pick` | `string` (category id) | Searchable single category picker with photo, product count, Active/Draft badge, and **+ New category** |
| `category_list` | `string[]` (category ids) | Multi-select category list with drag-to-reorder, bulk **Add all**, max cap (default 8, set via `maxItems`), and **+ New category** |
| `product_pick` | `string` (product id) | Searchable single product picker with photo, price, category filter, Active/Draft badge, and **+ New product** |
| `product_multi` | `string[]` (product ids) | Multi-select product list with drag-to-reorder, category filter, Active/Draft badges, bulk **Add all**, and **+ New product** |
| `url` | `StructuredLinkValue` or legacy `string` | Shared searchable link picker grouped by **Pages** (Home, Shop all, Blog, Contact, custom pages), **Categories**, **Products**, **Blog posts** (when `planHasBlog`), and **Custom link** (`https://` or `/...`). Websites hide shop groups and use website wording. |

## Shared link picker (`type: "url"`)

Every `url` field (buttons, hero/banner CTAs, footer links, tiles) automatically uses the shared `LinkPicker` in `ThemeFieldEditor`:
- Stores a stable `{ type, id, url, label }` reference so renaming a page, category, product, or blog post never breaks the link.
- `getStoreConfig` resolves all references to their current live URLs on render, and resolves deleted, hidden, unpublished, or draft targets to `""` (never a dead link).
- Old saved string links keep working automatically and show as **Custom link** (or their built-in label for `/`, `/collections/all`, `/blog`, `/contact`).

## Switching a category-tile section (example: REPVALE tiles)

### 1. Definition (`definition.ts`)

Swap the tile repeater's `itemFields` to `createCategoryTileItemFields()` from `@/lib/themes/sectionBuilders`:

```ts
import { createCategoryTileItemFields } from "@/lib/themes/sectionBuilders";

{
  key: "tiles",
  label: "Category tiles",
  type: "repeater",
  maxItems: 8,
  defaultValue: SAMPLE_TILES, // keeps fresh stores populated
  itemFields: createCategoryTileItemFields(),
}
```

What the editor gives you automatically:
- Picking a category fills the tile's title, photo, and link from that category.
- Title and photo stay editable overrides, with **Use category name** and **Use category photo** reset buttons when overridden.
- **+ New category** creates a category in a side panel and selects it without losing unsaved editor changes.
- Deleted or hidden categories show a warning (`"This category was removed. Pick another."`).

### 2. Renderer (`Section.tsx`)

Resolve the tiles with `resolveCategoryTiles` from `@/lib/themes/catalogPicker`:

```ts
import { resolveCategoryTiles } from "@/lib/themes/catalogPicker";

const tiles = resolveCategoryTiles(settings.tiles, categories, {
  isPreview,
  samples: SAMPLE_TILES,
  products, // optional: falls back to the category's first live product photo
});
```

What the resolver handles automatically:
- **Picked live category**: returns the category's name, photo (or override), and `/collections/<slug>` link.
- **Nothing picked yet**: returns the sample tile (sample-data rule) with `tile.editorNotice === "Pick a category"` in preview.
- **Old saved URL tiles**: tiles saved before the switch (with `link` and no `categoryId`) keep working with `source: "legacy"` and zero data migration.
- **Deleted, hidden, or empty category**: omitted (`null`) on the live store by default so shoppers never see a dead link, hidden category, or empty collection (uses `category.product_count` populated across the full catalogue by `resolveStorefront`, or `products` if passed); shown in editor preview with `tile.editorNotice`. Pass `requireProducts: false` only if a section explicitly wants to show empty categories.

## Switching a category list or featured product

- **Category grid (`category_list`)**: declare `{ key: "categoryIds", label: "Categories", type: "category_list", maxItems: 8 }` and read with `resolveCategoryList(settings.categoryIds, categories, { isPreview, products })` (or `selectCategoryGridItems` for `source: "all" | "manual"` sections). Hidden and empty categories are skipped on live stores by default. The shared `CategoryGridSection` already uses this.
- **Single featured / hero product (`product_pick`)**: declare `{ key: "productId", label: "Featured product", type: "product_pick" }` and read with `resolvePickedProduct(settings.productId, products, { isPreview, hideSoldOut: settings.hideSoldOut === true })`.
- **Product shelf (`product_multi`)**: add an optional `{ key: "hideSoldOut", label: "Hide sold-out products", type: "boolean", defaultValue: false }` toggle; the shared `FeaturedProductsSection` already honours `settings.hideSoldOut`, or call `resolvePickedProducts(settings.productIds, products, { isPreview, hideSoldOut })` in custom sections.
