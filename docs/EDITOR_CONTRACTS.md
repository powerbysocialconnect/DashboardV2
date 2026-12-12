# PixeoCommerce Editor & Navigation Contracts

Owner: Vera (Core Systems)
Consumers: Pixel (Editor UI), Kai (Dashboard / Pages / Navigation UI), Axel (Theme Definitions), Patch (Shared Section Fixes), Nexus (Help Copy & Glossary), Orion (Integration), Sage (Review), Diuse (UI Check).

Status: v1.1 — Approved with Sage's clarifications folded in. All contracts are additive and backward-compatible with existing v2 themes and `store_theme_configs` rows.

---

## 0. Plain-Word Glossary (Owner-Facing UI)

Never show internal/developer jargon in the owner dashboard or theme editor. Use these plain-English labels everywhere:

| Internal term | Owner-facing label |
|---|---|
| Section | Part of the page |
| Block / Repeater item | Item |
| Template | Page type |
| Anchor / Anchor ID | Jump link |
| Slug / Handle | Web address |
| Token | Theme colour / Theme font |
| Draft (saved, not live) | Draft |
| Local in-editor edits (not yet saved) | Unsaved changes |
| Collection | Category |

---

## 1. Field & Section Metadata (`lib/themes/types.ts`)

### 1.1 Extended `ThemeFieldDefinition`

Existing fields remain valid with zero breaking changes. Add these optional metadata properties:

```ts
export type FieldLevel = "simple" | "advanced";
export type FieldGroup = "content" | "layout" | "style";

export interface FieldVisibilityCondition {
  /** Sibling field key in the same section (or repeater item) */
  field: string;
  /** Show when sibling value strictly equals this value */
  equals?: unknown;
  /** Show when sibling value does NOT equal this value */
  notEquals?: unknown;
  /** Show when sibling value is included in this list */
  in?: unknown[];
}

export interface ThemeFieldDefinition {
  key: string;
  /** Plain-English label (no jargon) */
  label: string;
  type: ThemeFieldType;
  required?: boolean;
  defaultValue?: unknown;
  placeholder?: string;
  /** One-line plain-English hint shown under the input (preferred over helpText) */
  hint?: string;
  /** Legacy alias for hint; still supported by the editor */
  helpText?: string;

  /** Simple mode (default) vs Advanced switch */
  level?: FieldLevel;
  /** Settings panel grouping inside a section */
  group?: FieldGroup;
  /** Conditional visibility: hides field when condition is not met */
  visibleWhen?: FieldVisibilityCondition;
  /** Marks default sample content so UI can show "Sample: replace with your own" */
  isSample?: boolean;
  /** Optional one-click replacement action for sample content */
  sampleAction?: "use_my_products" | "use_my_categories";

  options?: ThemeFieldOption[];
  maxLength?: number;
  minLength?: number;
  min?: number;
  max?: number;
  step?: number;
  itemFields?: ThemeFieldDefinition[];
  maxItems?: number;
}
```

### 1.2 Extended `ThemeSectionDefinition`

```ts
export type EditorZone = "header" | "page" | "footer";
export type EditorPageType = "home" | "product" | "cart" | "contact" | "page";

export interface SectionHelpTip {
  /** Short plain-English tip shown in the "?" popover */
  text: string;
  /** Optional 30-second GIF or short video URL (local asset under /help/) */
  mediaUrl?: string;
}

export interface ThemeSectionDefinition {
  id: string;
  type: string;
  label: string;
  /** One-line plain-English description under the section heading */
  hint?: string;
  /** Legacy alias for hint */
  description?: string;
  /** Left-sidebar tree group. Defaults to "page" ("header"/"footer" inferred if id matches). */
  zone?: EditorZone;
  /** Which page switcher tabs include this section. Defaults to ["home"]. */
  pages?: EditorPageType[];
  /** Inline "?" help content (owned by Nexus) */
  helpTip?: SectionHelpTip;
  fields: ThemeFieldDefinition[];
  supportsToggle?: boolean;
  defaultEnabled?: boolean;
}
```

### 1.3 Simple / Advanced Filtering Engine (`lib/themes/fieldFiltering.ts`)

Vera implements and exports pure helpers used by Pixel's settings panel and `theme:check`:

```ts
export type EditorMode = "simple" | "advanced";

export interface FilteredSectionFields {
  visible: ThemeFieldDefinition[];
  byGroup: Record<FieldGroup, ThemeFieldDefinition[]>;
  hiddenAdvancedCount: number;
  hiddenConditionalCount: number;
}

export function isFieldVisibleByCondition(
  field: ThemeFieldDefinition,
  values: Record<string, unknown>
): boolean;

export function inferFieldLevel(field: ThemeFieldDefinition): FieldLevel;
export function inferFieldGroup(field: ThemeFieldDefinition): FieldGroup;

export function filterSectionFields(
  fields: ThemeFieldDefinition[],
  values: Record<string, unknown>,
  mode: EditorMode
): FilteredSectionFields;
```

**Default inference rules (when a theme hasn't migrated a field yet — evaluated independently, first match wins in the order listed):**
- `level`: (1) explicit `field.level`, (2) `field.type === "font"` -> `"advanced"`, (3) key matches `/anchor|aria|offset|css|class|padding|margin|radius|aspect|columns|cardstyle|overlay|opacity|font/i` -> `"advanced"`, (4) otherwise `"simple"`.
- `group`: (1) explicit `field.group`, (2) `field.type` is `"color"` or `"font"`, or key matches `/color|bg|background|font|style|radius|overlay|opacity/i` -> `"style"`, (3) key matches `/layout|align|columns|grid|spacing|padding|margin|height|width|position|order|limit|count|offset|skip/i` -> `"layout"`, (4) otherwise `"content"`.
- **Simple-mode cap:** Each section should expose **at most 6** `level: "simple"` fields. `theme:check` warns when a section exceeds 6 simple fields.

---

## 2. Section / Block Model & Inline Preview Bridge

### 2.1 Sections and Blocks
- **Sections** live in `ThemeConfigData.sections[sectionId]` and are ordered by `sectionOrder: string[]`.
- Pixel's left sidebar groups sections into **Header**, **Page**, and **Footer** using `section.zone` (default `"page"`). Reordering only moves sections within `"page"`; header stays top and footer stays bottom.
- **Blocks** are items inside a `type: "repeater"` field (for example, each Category Circle in Beauty Klub).
- Every block item supports an optional stable `_id?: string` (assigned on creation if absent) so drag-reorder, Undo/Redo, and preview click-to-select remain stable even when labels are empty or duplicated.

### 2.2 Preview <-> Editor `postMessage` Contract (Same-Origin Only)

Storefront preview runs inside an iframe at `/theme-preview/<code>?...` (or `/store/<subdomain>?previewDraft=1`). Both sides MUST verify `event.origin === window.location.origin` (and the editor verifies `event.source === iframe.contentWindow`). The storefront bridge ONLY activates inside a same-origin editor iframe (`isPreview` or `?editor=1`/`?previewDraft=1` with `window.self !== window.top`); it never runs on a live store.

| Direction | `type` | Payload |
|---|---|---|
| Preview -> Editor | `pixeo:editor:select` | `{ sectionId: string; blockId?: string | null; repeaterKey?: string | null; blockIndex?: number | null; fieldKey?: string | null }` |
| Preview -> Editor | `pixeo:editor:inline-edit` | Top-level field: `{ sectionId: string; fieldKey: string; value: string }`<br>Repeater block field: `{ sectionId: string; repeaterKey: string; blockIndex: number; blockId: string; fieldKey: string; value: string }` |
| Editor -> Preview | `pixeo:editor:highlight` | `{ sectionId: string | null; blockId?: string | null }` |
| Editor -> Preview | `pixeo:editor:draft-update` | `{ themeCode: string; tokens: Record<string, unknown>; sections: Record<string, unknown>; sectionOrder: string[] }` |

#### DOM Annotation Attributes (Shared Storefront Helpers)
- Section wrapper: `data-editor-section="<sectionId>"` (optional `data-editor-label="<Human Part Name>"`)
- Editable text field: `data-editor-field="<fieldKey>"`
- Repeater block item wrapper: `data-editor-repeater="<repeaterKey>"` and `data-editor-block="<index>"` (0-based integer index as string, e.g. `"0"`)

#### Repeater Block Storage Shape
Repeater fields are stored as an array of plain objects at `sections[sectionId][repeaterKey][blockIndex][fieldKey]` (for example `sections.promo_tiles.tiles[0].title` or `sections.faq_accordion.items[1].question`).
When applying a repeater `pixeo:editor:inline-edit` message in `ThemeEditor.tsx`:
1. Validate `sectionId` exists in `themeDef.editableSections`, `repeaterKey` matches a `type: "repeater"` field on that section, and `fieldKey` exists in `repeaterField.itemFields`.
2. Start from `sections[sectionId]?.[repeaterKey]` (or `repeaterField.defaultValue` if not yet overridden), verify `0 <= blockIndex < list.length`, clone the array, update `list[blockIndex] = { ...list[blockIndex], [fieldKey]: value }`, and mark the draft dirty.

---

## 3. Menus Data Model & Navigation API

### 3.1 Database Tables (Additive Migration, TEST DB First)

```sql
CREATE TABLE public.store_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  handle text NOT NULL CHECK (handle ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' AND length(handle) <= 60),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 80),
  location text NOT NULL DEFAULT 'custom' CHECK (location IN ('header', 'footer', 'custom')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, handle)
);

CREATE TABLE public.store_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.store_menus(id) ON DELETE CASCADE,
  parent_id uuid NULL REFERENCES public.store_menu_items(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
  link_type text NOT NULL CHECK (link_type IN ('page', 'category', 'product', 'custom')),
  target_id uuid NULL,
  target_url text NULL,
  open_in_new_tab boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

- **RLS:** `public.owns_store(store_id)` for owner/admin `ALL`; `public.is_store_publicly_accessible(store_id)` for public `SELECT`.
- **Nesting rule:** Max depth = 2 (top-level items + one level of dropdown children). Enforced by API validation.
- **URL safety:** `custom` URLs must be relative (`/...`), `https://...`, `http://...`, `mailto:...`, or `tel:...` (blocks `javascript:`, `data:`, protocol-relative `//`).

### 3.2 TypeScript Types (`lib/menus/types.ts`)

```ts
export type MenuLocation = "header" | "footer" | "custom";
export type MenuLinkType = "page" | "category" | "product" | "custom";

export interface StoreMenuItem {
  id: string;
  menuId: string;
  parentId: string | null;
  label: string;
  linkType: MenuLinkType;
  targetId: string | null;
  targetUrl: string | null;
  /** Resolved storefront href (computed server-side from targetId or targetUrl; empty if target missing) */
  resolvedHref: string;
  /** True in dashboard responses when target_id points to a deleted, unpublished, hidden, or inactive item */
  targetMissing?: boolean;
  /** Plain-English dashboard warning when targetMissing is true (e.g. "Page missing") */
  missingReason?: string;
  openInNewTab: boolean;
  position: number;
  children?: StoreMenuItem[];
}

export interface StoreMenu {
  id: string;
  storeId: string;
  handle: string;
  title: string;
  location: MenuLocation;
  items: StoreMenuItem[];
}
```

### 3.3 Navigation REST API

All routes enforce owner-or-admin auth via a new shared helper `assertStoreOwnerOrAdmin(storeId)` (`lib/stores/assertStoreOwnerOrAdmin.ts`).

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/dashboard/stores/[id]/menus` | Strictly read-only (no writes on GET). Lists all menus with nested `items[]`, `resolvedHref`, and `targetMissing` flags. |
| `POST` | `/api/dashboard/stores/[id]/menus` | Creates a new menu (`{ title, handle?, location }`), using `ON CONFLICT` safety for default handles (`header`, `footer`). |
| `PUT` | `/api/dashboard/stores/[id]/menus/[menuId]` | Atomically updates menu `title`, `location`, and full `items` tree in a single Postgres transaction via the `replace_store_menu_items` RPC (validates max depth 2, safe URLs, ownership). |
| `DELETE` | `/api/dashboard/stores/[id]/menus/[menuId]` | Returns `400` for `header` and `footer` menus (cannot be deleted); returns `200` and deletes `custom` menus. |
| `POST` | `/api/dashboard/stores/[id]/menus/[menuId]/items` | Quick-append a single item (used by Kai's "Add to Header menu?" prompt after creating a page). |

### 3.4 Storefront Resolution, Dead-Link Safety & Fallback (`lib/menus/resolveStoreMenus.ts`)

- `loadResolvedStoreMenus(client, storeId)` returns `{ header: StoreMenuItem[], footer: StoreMenu[] }`.
- **Dead-link rule (founder rule: no link goes nowhere):** On the storefront, any item whose `target_id` points to a deleted or unpublished page, inactive/hidden category, or inactive/hidden product is **omitted** (along with empty dropdown parents that have no valid link or children). In the dashboard (`GET /menus`), those items remain visible and flagged `targetMissing: true` with a plain-English reason (`"Page missing"`, `"Category missing"`, `"Product missing"`).
- If a store has no `store_menus` rows yet, it falls back to published `store_pages` where `show_in_header = true` / `show_in_footer = true` so existing stores keep working unchanged.
- `loadMenuUsageMap(client, storeId)` returns `{ pages: Record<pageId, string[]>, categories: Record<categoryId, string[]> }` (e.g. `["Header menu", "Footer menu"]`) for Kai's **"Used in"** badges.

---

## 4. Link Picker Contract

Used in Theme Editor (`type: "url"` fields), Navigation tab (Kai), and Rich Page Editor (Kai).

### 4.1 Search API: `GET /api/dashboard/stores/[id]/link-targets`

Query params:
- `q?: string` — optional case-insensitive substring filter
- `type?: "all" | "page" | "category" | "product"` (default `"all"`)

**Live-target rule:** Returns ONLY published pages (`is_published = true`), active categories (`active = true`), and active visible products (`status = 'active' AND visibility <> 'hidden'`), so owners cannot accidentally create dead links to draft or hidden items.

Response (`200 OK`):

```ts
export interface LinkTargetOption {
  type: "page" | "category" | "product";
  id: string;
  label: string;
  href: string;
  /** Optional secondary text (e.g. "/pages/about", "Draft", product price) */
  subtitle?: string;
  imageUrl?: string | null;
  isDraft?: boolean;
}

export interface LinkTargetsResponse {
  pages: LinkTargetOption[];
  categories: LinkTargetOption[];
  products: LinkTargetOption[];
}
```

### 4.2 Component Props (`components/theme-editor/LinkPicker.tsx`)

```ts
export interface StructuredLinkValue {
  type: "page" | "category" | "product" | "custom";
  id?: string | null;
  url: string;
  label?: string;
}

export interface LinkPickerProps {
  storeId: string;
  /** Accepts either a plain URL string or a StructuredLinkValue */
  value: string | StructuredLinkValue | null | undefined;
  /** Emits plain URL string when valueMode="url" (default), or StructuredLinkValue when valueMode="structured" */
  onChange: (next: string | StructuredLinkValue) => void;
  valueMode?: "url" | "structured";
  allowedTypes?: Array<"page" | "category" | "product" | "custom">;
  placeholder?: string;
  disabled?: boolean;
}
```

Helper `resolveLinkUrl(value: string | StructuredLinkValue | null | undefined): string` is exported from `lib/themes/linkValue.ts` so themes and validators handle both shapes seamlessly.

---

## 5. Draft / Publish / Undo / Discard Contract

### 5.1 Database Columns on `public.store_theme_configs` (Additive Migration)

```sql
ALTER TABLE public.store_theme_configs
  ADD COLUMN IF NOT EXISTS draft_theme_code text NULL,
  ADD COLUMN IF NOT EXISTS draft_theme_settings jsonb NULL,
  ADD COLUMN IF NOT EXISTS draft_homepage_layout jsonb NULL,
  ADD COLUMN IF NOT EXISTS draft_updated_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS published_at timestamptz NULL;
```

- **Live storefront safety:** `getStoreConfig()` ONLY reads published columns (`theme_code`, `theme_settings`, `homepage_layout`) and `stores.logo_url`.
- **Logo draft isolation:** Draft saves NEVER write `stores.logo_url` (which would go live immediately). Instead, `logoUrl` is stored inside `draft_theme_settings.logoUrl` and synced to `stores.logo_url` ONLY when the owner presses Publish.
- **Draft preview:** When `?previewDraft=1` is passed AND the request is authenticated as the store owner or platform admin, the preview route resolves `draft_*` (and `draft_theme_settings.logoUrl`, falling back to published if `draft_theme_settings IS NULL`). Anonymous visitors never see drafts.

### 5.2 Draft / Publish REST API

| Method | Endpoint | Request / Response |
|---|---|---|
| `GET` | `/api/dashboard/stores/[id]/theme-config` | Existing payload PLUS `hasDraft: boolean`, `draftUpdatedAt: string | null`, `publishedAt: string | null`, `draftThemeCode: string | null`, `draftResolvedConfig: ResolvedThemeConfig | null`, `draftSectionOrder: string[] | null`, `draftLogoUrl: string | null`. |
| `PUT` | `/api/dashboard/stores/[id]/theme-config/draft` | Body: `{ themeCode, tokens, sections, sectionOrder, logoUrl? }`. Validates schema + plan access, writes ONLY `draft_*` columns (stores `logoUrl` inside `draft_theme_settings`, never writes `stores.logo_url`). Returns `{ success: true, hasDraft: true, draftUpdatedAt }`. |
| `POST` | `/api/dashboard/stores/[id]/theme-config/publish` | Promotes `draft_*` (or optional body payload, which MUST run the exact same schema validation and plan entitlement checks as `PUT /draft`) to published columns + syncs `stores.logo_url`, clears `draft_*`, sets `published_at = now()`, revalidates storefront paths. Returns `{ success: true, themeCode, sectionOrder, publishedAt }`. |
| `DELETE` | `/api/dashboard/stores/[id]/theme-config/draft` | Clears `draft_*` columns (Discard changes). Returns `{ success: true, hasDraft: false }`. |
| `PUT` | `/api/dashboard/stores/[id]/theme-config` | Kept for backward compatibility: saves directly to published columns and clears any stale draft. |

### 5.3 Client Undo / Redo & Reset Hook (`lib/themes/useEditorHistory.ts`)

```ts
export interface EditorSnapshot {
  themeCode: string;
  tokens: Record<string, unknown>;
  sections: Record<string, Record<string, unknown>>;
  sectionOrder: string[];
  logoUrl: string;
}

export interface UseEditorHistoryReturn {
  current: EditorSnapshot;
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  push: (next: EditorSnapshot) => void;
  undo: () => void;
  redo: () => void;
  resetSection: (sectionId: string, sectionDefaults: Record<string, unknown>) => void;
  markSaved: (savedSnapshot?: EditorSnapshot) => void;
  replaceAll: (snapshot: EditorSnapshot) => void;
}
```

- Bounded to 50 snapshots in memory (`MAX_EDITOR_HISTORY = 50`).
- `resetSection(sectionId, sectionDefaults)` pushes a new snapshot so even a section reset can be undone.
