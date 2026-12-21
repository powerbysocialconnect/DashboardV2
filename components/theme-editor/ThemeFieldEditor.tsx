"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import React from "react";
import { liveSiteNoun } from "@/lib/themes/liveSiteWord";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronUp, ExternalLink, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react";
import type {
  ThemeFieldDefinition,
  ThemeDefinition,
  ThemeTokenDefinition,
  ThemeSectionDefinition,
} from "@/lib/themes/types";
import { ImageUploadField } from "./ImageUploadField";
import { useStallImageGuide } from "./StallImageSizeGuide";
import { StallButtonTierPicker, type StallPlanTier } from "./StallButtonTierPicker";
import { ButtonColourControl } from "./ButtonColourControl";
import { SectionColourControl } from "./SectionColourControl";
import { legacySectionColourKeys, readSectionColours, supportsSectionColours } from "@/lib/themes/sectionColours";
import {
  BUTTON_TOKEN_KEYS,
  LOW_CONTRAST_WARNING,
  autoButtonColours,
  effectiveButtonPair,
  themeHasSecondButtons,
  isReadablePair,
  parseHex,
} from "@/lib/themes/buttonColours";
import { ProductPicker, type PickerProduct } from "./ProductPicker";
import { CategoryPicker } from "./CategoryPicker";
import { PostPicker } from "./PostPicker";
import { applyCategoryPickToTile, DEFAULT_CATEGORY_LIST_MAX, type PickerCategory } from "@/lib/themes/catalogPicker";
import { isSectionFieldVisible } from "@/lib/themes/productSourceVisibility";
import { LinkPicker } from "./LinkPicker";
import { ManageProjectsLink } from "./ManageProjectsLink";
import { sectionShowsProjects } from "@/lib/theme-editor/manageProjects";
import { SAMPLE_CIRCLES_NOTICE, showSampleCirclesNotice } from "@/lib/theme-editor/sampleCirclesNotice";
import {
  MAX_VISIBLE_PART_CONTROLS,
  isFieldVisibleByCondition,
  filterSectionFields,
  isOwnerHiddenField,
  splitPartFields,
  splitRowFields,
  isPairableField,
  TWO_COLUMN_MIN_PANEL_WIDTH,
  type EditorMode,
} from "@/lib/themes/fieldFiltering";
import {
  BUTTON_STYLE_OPTIONS,
  getFontOptionsForValue,
  resolveTokenColorDisplay,
} from "@/lib/themes/tokenFieldMeta";
import {
  getLiveSampleFieldState,
  isLiveSampleListItem,
  isUnconfirmedSample,
  toggleConfirmedSample,
} from "@/lib/themes/liveHonestWords";

/** Path segments of a validation error, e.g. "sections.hero.cards[2].title" -> ["sections","hero","cards","2","title"]. */
function pathSegments(path: string): string[] {
  return path.split(/[.[\]/:]+/).filter(Boolean);
}

/**
 * Small plain tag on a closed line (list row or "More options") that hides
 * sample words the live store will not show as they are.
 */
function SampleWordsMarker() {
  return (
    <span
      className="shrink-0 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-medium leading-4 text-amber-900"
      data-testid="sample-words-marker"
    >
      Sample words
    </span>
  );
}

/**
 * A list field (repeater) shown as closed rows. Only one row is open at a time.
 * The main item fields show when a row opens; the rest sit behind "More options".
 * A row or "More options" with an error, or the row a preview click points at, opens by itself.
 */
function RepeaterField({
  field,
  items,
  onChange,
  categories,
  products,
  currency,
  productsEndpoint,
  categoriesEndpoint,
  uploadEndpoint,
  storeId,
  sectionId,
  errorPaths = [],
  focus = null,
  isSampleItem,
  onCategoryCreated,
  onProductCreated,
  themeCode = "",
}: {
  themeCode?: string;
  field: ThemeFieldDefinition;
  items: Record<string, unknown>[];
  onChange: (val: unknown) => void;
  categories: PickerCategory[];
  products: PickerProduct[];
  currency: string;
  productsEndpoint?: string;
  categoriesEndpoint?: string;
  uploadEndpoint?: string;
  storeId?: string;
  sectionId: string;
  errorPaths?: string[];
  focus?: { sectionId: string; repeaterKey?: string; blockIndex?: number; fieldKey?: string; nonce: number } | null;
  /** True when this item still holds unconfirmed sample words; its closed row then shows a marker. */
  isSampleItem?: (item: Record<string, unknown>) => boolean;
  onCategoryCreated?: (category: PickerCategory) => void;
  onProductCreated?: (product: PickerProduct) => void;
}) {
  const allItemFields = field.itemFields ?? [];
  // The button colour fields are drawn as one control under their button's text field.
  const itemFields = allItemFields.filter((sub) => !sub.isButtonColourField);
  const maxItems = field.maxItems ?? 20;
  const { main: mainFields, more: extraFields } = splitRowFields(itemFields);
  const hasPicture = itemFields.some((sub) => sub.type === "image");
  const [openIndex, setOpenIndex] = React.useState<number | null>(null);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const addedRef = React.useRef(false);

  // A newly added row opens by itself.
  React.useEffect(() => {
    if (addedRef.current) {
      addedRef.current = false;
      setOpenIndex(items.length - 1);
      setMoreOpen(false);
    }
  }, [items.length]);

  // A preview click on this list opens its row and, if needed, "More options".
  React.useEffect(() => {
    if (!focus || focus.repeaterKey !== field.key) return;
    if (typeof focus.blockIndex === "number") setOpenIndex(focus.blockIndex);
    setMoreOpen(extraFields.some((sub) => sub.key === focus.fieldKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  // An error inside a closed row or closed "More options" opens it.
  const rowsWithError = items
    .map((_, idx) => idx)
    .filter((idx) =>
      errorPaths.some((p) => {
        const s = pathSegments(p);
        return s.includes(field.key) && s.includes(String(idx));
      })
    );
  const moreHasError = extraFields.some((sub) =>
    errorPaths.some((p) => pathSegments(p).includes(sub.key))
  );
  React.useEffect(() => {
    if (rowsWithError.length > 0) setOpenIndex(rowsWithError[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowsWithError.join(",")]);
  React.useEffect(() => {
    if (moreHasError) setMoreOpen(true);
  }, [moreHasError]);

  const defaultItems = Array.isArray(field.defaultValue)
    ? (field.defaultValue as Record<string, unknown>[])
    : [];

  const updateItem = (index: number, key: string, val: unknown) => {
    const updated = [...items];
    const current = updated[index] ?? {};
    if (categoryPickField && key === categoryPickField.key && typeof val === "string") {
      const prevId = String(current[key] ?? "").trim();
      const prevCategory = prevId ? categoriesById.get(prevId) ?? null : null;
      const nextCategory = val.trim() ? categoriesById.get(val.trim()) ?? null : null;
      updated[index] = applyCategoryPickToTile(current, key, val, {
        sampleItem: defaultItems[index] ?? defaultItems[0] ?? null,
        sampleItems: defaultItems,
        existingItems: items,
        itemIndex: index,
        prevCategory,
        nextCategory,
      });
    } else {
      updated[index] = { ...current, [key]: val };
    }
    onChange(updated);
  };

  const addItem = () => {
    const emptyItem: Record<string, unknown> = {};
    for (const sub of allItemFields) {
      emptyItem[sub.key] = sub.defaultValue ?? "";
    }
    addedRef.current = true;
    onChange([...items, emptyItem]);
  };

  const removeItem = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
    setOpenIndex((cur) => (cur === index ? null : cur !== null && cur > index ? cur - 1 : cur));
    setMoreOpen(false);
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const updated = [...items];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    onChange(updated);
    // Keep the open row open at its new place; a closed row stays closed.
    setOpenIndex((cur) => (cur === index ? target : cur === target ? index : cur));
  };

  const categoryPickField = itemFields.find((sub) => sub.type === "category_pick");
  const categoriesById = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const pickedCategoryOf = (item: Record<string, unknown>): PickerCategory | null => {
    if (!categoryPickField) return null;
    const id = String(item[categoryPickField.key] ?? "").trim();
    return id ? categoriesById.get(id) ?? null : null;
  };

  const categoryTileStateOf = (item: Record<string, unknown>): "none" | "missing" | "draft" | "ok" | null => {
    if (!categoryPickField) return null;
    const id = String(item[categoryPickField.key] ?? "").trim();
    if (!id) {
      const linkVal = String(item.link ?? "").trim();
      return linkVal && linkVal !== "/collections/all" ? "ok" : "none";
    }
    const cat = categoriesById.get(id);
    if (!cat) return "missing";
    if (cat.active === false) return "draft";
    return "ok";
  };

  const titleOf = (item: Record<string, unknown>, idx: number) => {
    const text = itemFields.find(
      (sub) => (sub.type === "text" || sub.type === "textarea") && String(item[sub.key] ?? "").trim()
    );
    if (text) return String(item[text.key]).trim();
    const cat = pickedCategoryOf(item);
    if (cat) return cat.name;
    return `${hasPicture ? "Picture" : "Item"} ${idx + 1}`;
  };

  const picOf = (item: Record<string, unknown>) => {
    const img = itemFields.find((sub) => sub.type === "image" && String(item[sub.key] ?? "").trim());
    if (img) return String(item[img.key]);
    const cat = pickedCategoryOf(item);
    return cat?.image_url || null;
  };

  const renderSub = (sub: ThemeFieldDefinition | ThemeTokenDefinition, item: Record<string, unknown>, idx: number) => {
    const pickedCat = pickedCategoryOf(item);
    const isTitleOverrideField =
      Boolean(pickedCat) &&
      sub.type === "text" &&
      (sub.key === "title" || sub.key === "label" || sub.key === "name" || sub.key === "heading");
    const isImageOverrideField =
      Boolean(pickedCat) &&
      sub.type === "image" &&
      (sub.key === "image" || sub.key === "photo" || sub.key === "imageUrl");
    const hasCustomTitle = isTitleOverrideField && String(item[sub.key] ?? "").trim() !== "";
    const hasCustomImage = isImageOverrideField && String(item[sub.key] ?? "").trim() !== "";

    return sub.type === "boolean" ? (
      <div key={sub.key} className="flex items-center justify-between gap-4">
        <Label htmlFor={`sw-${sectionId}_${field.key}_${idx}_${sub.key}`} className="min-w-0 flex-1 text-xs">{sub.label}</Label>
        <Switch
          id={`sw-${sectionId}_${field.key}_${idx}_${sub.key}`}
          aria-label={sub.label}
          className="shrink-0"
          checked={Boolean(item[sub.key] ?? sub.defaultValue)}
          onCheckedChange={(checked) => updateItem(idx, sub.key, checked)}
        />
      </div>
    ) : (
      <div key={sub.key} className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">{sub.label}</Label>
          {hasCustomTitle && (
            <button
              type="button"
              className="text-[11px] font-medium text-primary hover:underline"
              onClick={() => updateItem(idx, sub.key, "")}
              data-testid={`reset-category-name-${idx}`}
            >
              Use category name
            </button>
          )}
          {hasCustomImage && (
            <button
              type="button"
              className="text-[11px] font-medium text-primary hover:underline"
              onClick={() => updateItem(idx, sub.key, "")}
              data-testid={`reset-category-photo-${idx}`}
            >
              Use category photo
            </button>
          )}
        </div>
        <FieldInput
          themeCode={themeCode}
          field={
            isTitleOverrideField && pickedCat && !hasCustomTitle
              ? { ...sub, placeholder: pickedCat.name }
              : sub
          }
          value={item[sub.key]}
          categories={categories}
          products={products}
          currency={currency}
          productsEndpoint={productsEndpoint}
          categoriesEndpoint={categoriesEndpoint}
          uploadEndpoint={uploadEndpoint}
          storeId={storeId}
          sectionId={`${sectionId}_${field.key}_${idx}`}
          compact={true}
          onCategoryCreated={onCategoryCreated}
          onProductCreated={onProductCreated}
          onChange={(v) => updateItem(idx, sub.key, v)}
        />
        {isTitleOverrideField && !hasCustomTitle && pickedCat && (
          <p className="text-[11px] text-muted-foreground">
            Using category name: {pickedCat.name}
          </p>
        )}
        {isImageOverrideField && !hasCustomImage && pickedCat && (
          <div className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
            {pickedCat.image_url ? (
              <>
                <img
                  src={pickedCat.image_url}
                  alt={pickedCat.name}
                  className="h-8 w-8 rounded border object-cover shrink-0"
                />
                <span>Using category photo.</span>
              </>
            ) : (
              <span>Category has no photo yet.</span>
            )}
          </div>
        )}
        {(sub as ThemeFieldDefinition).buttonColour && (
          <ButtonColourControl
            labelKey={sub.key}
            values={item}
            idPrefix={`${sectionId}_${field.key}_${idx}`}
            onChange={(k, v) => updateItem(idx, k, v)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        const pic = picOf(item);
        const name = titleOf(item, idx);
        const bodyId = `rep-${sectionId}-${field.key}-${idx}`;
        const sampleItem = isSampleItem ? isSampleItem(item) : false;
        const catTileState = categoryTileStateOf(item);
        // "More options" inside an open row: marked when the item is sample words and a field behind it has text.
        const sampleInRowMore =
          sampleItem &&
          extraFields.some(
            (sub) => (sub.type === "text" || sub.type === "textarea" || sub.type === "richtext") && String(item[sub.key] ?? "").trim()
          );
        return (
          <div key={idx} className="rounded-lg border bg-background">
            <div className="flex items-center gap-2 p-2">
              <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() => {
                  setOpenIndex(isOpen ? null : idx);
                  setMoreOpen(false);
                }}
              >
                {pic ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pic} alt="" className="h-8 w-8 shrink-0 rounded object-cover" />
                ) : (
                  <span className="h-8 w-8 shrink-0 rounded bg-muted" aria-hidden="true" />
                )}
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                  <span className="w-full min-w-0 truncate text-sm font-medium">{name}</span>
                  {!isOpen && catTileState === "missing" && (
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-medium leading-4 text-amber-900">
                      Category removed
                    </span>
                  )}
                  {!isOpen && catTileState === "draft" && (
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-medium leading-4 text-amber-900">
                      Draft category
                    </span>
                  )}
                  {!isOpen && catTileState === "none" && (
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-border bg-muted/60 px-1.5 text-[10px] font-medium leading-4 text-muted-foreground">
                      Pick a category
                    </span>
                  )}
                  {!isOpen && sampleItem && <SampleWordsMarker />}
                </span>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 sm:h-8 sm:w-8"
                onClick={() => move(idx, -1)}
                disabled={idx === 0}
                aria-label={`Move ${name} up`}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 sm:h-8 sm:w-8"
                onClick={() => move(idx, 1)}
                disabled={idx === items.length - 1}
                aria-label={`Move ${name} down`}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 sm:h-8 sm:w-8"
                onClick={() => removeItem(idx)}
                aria-label={`Remove ${name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {isOpen && (
              <div id={bodyId} className="space-y-2.5 border-t p-3">
                {mainFields.map((sub) => renderSub(sub, item, idx))}
                {extraFields.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-expanded={moreOpen}
                      onClick={() => setMoreOpen((v) => !v)}
                    >
                      {moreOpen ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                      More options
                      {!moreOpen && sampleInRowMore && <SampleWordsMarker />}
                    </button>
                    {moreOpen && extraFields.map((sub) => renderSub(sub, item, idx))}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      {items.length < maxItems && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addItem}
          className="h-11 w-full sm:h-9"
        >
          <Plus className="mr-2 h-3 w-3" /> Add item
        </Button>
      )}
    </div>
  );
}

/**
 * Renders a single field based on its schema definition.
 */
function FieldInput({
  field,
  value,
  onChange,
  categories = [],
  products = [],
  contextValues = {},
  tokenValues,
  uploadEndpoint,
  storeId,
  sectionId = "theme",
  compact = false,
  currency = "GBP",
  productsEndpoint,
  categoriesEndpoint,
  pickerLimit = null,
  onCategoryCreated,
  onProductCreated,
  onSiblingChange,
  onStallPreview,
  themeCode = "",
}: {
  themeCode?: string;
  /** Sets another setting from this field (the button picker also sets the button pack). */
  onSiblingChange?: (key: string, value: unknown) => void;
  /** Shows a locked button choice in the preview without saving it. */
  onStallPreview?: (preview: Record<string, string> | null) => void;
  field: ThemeFieldDefinition | ThemeTokenDefinition;
  value: unknown;
  onChange: (val: unknown) => void;
  categories?: PickerCategory[];
  products?: PickerProduct[];
  contextValues?: Record<string, unknown>;
  /** Current theme colours, so an automatic section colour shows its real swatch. */
  tokenValues?: Record<string, unknown>;
  uploadEndpoint?: string;
  storeId?: string;
  sectionId?: string;
  compact?: boolean;
  /** Store currency for product prices in the picker. */
  currency?: string;
  /** Owner product search & create endpoint for the picker. */
  productsEndpoint?: string;
  /** Owner category create endpoint for the picker. */
  categoriesEndpoint?: string;
  /** The section's "Number of products", used by the product picker hint. */
  pickerLimit?: number | null;
  onCategoryCreated?: (category: PickerCategory) => void;
  onProductCreated?: (product: PickerProduct) => void;
}) {
  const stallGuide = useStallImageGuide();
  const fieldType = field.type;
  const placeholder =
    "placeholder" in field ? (field as ThemeFieldDefinition).placeholder : undefined;

  switch (fieldType) {
    case "font": {
      const fontOptions = getFontOptionsForValue(value, field.defaultValue);
      const currentFont = String(value ?? field.defaultValue ?? "").trim();
      const allowedFonts = new Set(fontOptions.map((o) => o.value));
      const safeFont = currentFont && allowedFonts.has(currentFont) ? currentFont : "";
      return (
        <Select value={safeFont} onValueChange={(v) => onChange(v)}>
          <SelectTrigger className="w-full text-left" data-testid={`token-font-${field.key}`}>
            <SelectValue placeholder="Choose a font…" />
          </SelectTrigger>
          <SelectContent>
            {fontOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    case "text": {
      const tokenOpts =
        "options" in field && Array.isArray(field.options) && field.options.length > 0
          ? field.options
          : field.key === "buttonStyle"
            ? BUTTON_STYLE_OPTIONS
            : null;
      if (tokenOpts) {
        const current = String(value ?? field.defaultValue ?? "");
        const allowed = new Set(tokenOpts.map((o) => o.value));
        const safeValue = current && allowed.has(current) ? current : "";
        return (
          <Select value={safeValue} onValueChange={(v) => onChange(v)}>
            <SelectTrigger className="w-full max-w-[220px]" data-testid={`token-select-${field.key}`}>
              <SelectValue placeholder="Select…" />
            </SelectTrigger>
            <SelectContent>
              {tokenOpts.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
      return (
        <Input
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={field.key === "radius" ? "w-full max-w-[220px]" : undefined}
        />
      );
    }

    case "textarea":
    case "richtext":
      return (
        <Textarea
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
        />
      );

    case "image":
      return (
        <ImageUploadField
          value={String(value ?? "")}
          onChange={(url) => onChange(url)}
          uploadEndpoint={uploadEndpoint}
          fieldKey={field.key}
          sectionId={sectionId}
          label={field.label}
          placeholder={placeholder || "https://… or /uploads/…"}
          compact={compact}
          isSample={Boolean(field.defaultValue) && String(value ?? "") === String(field.defaultValue)}
          bannerFocus={
            field.key === "bannerImage" &&
            contextValues &&
            (contextValues.bannerFocus === "left" ||
              contextValues.bannerFocus === "center" ||
              contextValues.bannerFocus === "right")
              ? (contextValues.bannerFocus as "left" | "center" | "right")
              : undefined
          }
        />
      );

    case "url":
      if (storeId && !(field as ThemeFieldDefinition).plainUrl) {
        return (
          <LinkPicker
            storeId={storeId}
            isStall={Boolean(stallGuide)}
            value={value as string | { type: "page" | "category" | "product" | "post" | "custom"; id?: string | null; url: string; label?: string } | null | undefined}
            onChange={(next) => onChange(next)}
            valueMode="structured"
            placeholder={placeholder}
          />
        );
      }
      return (
        <Input
          type="url"
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || "https://…"}
        />
      );

    case "number":
      return (
        <Input
          type="number"
          value={value !== undefined && value !== null ? String(value) : ""}
          onChange={(e) => {
            if (e.target.value === "") return onChange(undefined);
            let n = Number(e.target.value);
            const lo = (field as ThemeFieldDefinition).min;
            const hi = (field as ThemeFieldDefinition).max;
            if (Number.isFinite(n)) {
              if (hi !== undefined && n > hi) n = hi;
              if (lo !== undefined && n < lo) n = lo;
            }
            onChange(n);
          }}
          placeholder={placeholder}
          min={"min" in field ? (field as ThemeFieldDefinition).min : undefined}
          max={"max" in field ? (field as ThemeFieldDefinition).max : undefined}
          step={"step" in field ? (field as ThemeFieldDefinition).step : undefined}
        />
      );

    case "color": {
      const resolved = resolveTokenColorDisplay(
        value,
        field.defaultValue,
        tokenValues ? { ...contextValues, ...tokenValues } : contextValues
      );
      // A button setting on Auto shows the colour its button really has in this theme.
      const autoHex = (field as ThemeTokenDefinition).autoSwatchHex;
      const colorInfo = resolved.isAutoCss && autoHex ? { ...resolved, swatchHex: autoHex } : resolved;
      return (
        <div className="flex flex-wrap items-center gap-2" data-testid={`token-color-${field.key}`}>
          <input
            type="color"
            value={colorInfo.swatchHex}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${field.label} swatch`}
            className="h-9 w-11 shrink-0 cursor-pointer rounded border p-0.5 bg-background"
          />
          {colorInfo.isAutoCss ? (
            <>
              <div
                className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-xs text-muted-foreground"
                title="Automatically derived from your theme colours"
              >
                {(BUTTON_TOKEN_KEYS as readonly string[]).includes(field.key) ? "Auto (theme look)" : colorInfo.autoLabel}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-2.5 text-xs shrink-0"
                onClick={() => onChange(colorInfo.swatchHex)}
              >
                Custom
              </Button>
            </>
          ) : (
            <>
              <Input
                value={String(value ?? "")}
                onChange={(e) => onChange(e.target.value)}
                placeholder="#000000"
                className="min-w-[96px] flex-1 max-w-[160px] font-mono text-xs"
              />
              {colorInfo.canResetToAuto && typeof field.defaultValue === "string" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
                  onClick={() => onChange(field.defaultValue)}
                  title="Reset to automatic colour"
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  Auto
                </Button>
              )}
            </>
          )}
        </div>
      );
    }

    case "boolean":
      return (
        <Switch
          aria-label={field.label}
          checked={Boolean(value)}
          onCheckedChange={(checked) => onChange(checked)}
        />
      );

    case "category": {
      const safe = value ? String(value) : "__all__";
      const activeCats = categories.filter((c) => c.active !== false);
      return (
        <Select
          value={safe}
          onValueChange={(v) => onChange(v === "__all__" ? undefined : v)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select Category…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Products (No Filter)</SelectItem>
            {activeCats.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    case "category_link": {
      const activeCats = categories.filter((c) => c.active !== false);
      const parents = activeCats.filter((c) => !c.parent_id);
      const childrenByParent = new Map<string, typeof activeCats>();
      for (const c of activeCats) {
        if (!c.parent_id) continue;
        const list = childrenByParent.get(c.parent_id) ?? [];
        list.push(c);
        childrenByParent.set(c.parent_id, list);
      }
      const ordered: Array<{ cat: (typeof activeCats)[number]; isChild: boolean }> = [];
      const seen = new Set<string>();
      for (const p of parents) {
        ordered.push({ cat: p, isChild: false });
        seen.add(p.id);
        for (const ch of childrenByParent.get(p.id) ?? []) {
          ordered.push({ cat: ch, isChild: true });
          seen.add(ch.id);
        }
      }
      for (const c of activeCats) {
        if (!seen.has(c.id)) ordered.push({ cat: c, isChild: false });
      }
      const raw = typeof value === "string" ? value.trim() : "";
      const matched =
        raw && raw !== "__all__" && raw !== "__custom__"
          ? activeCats.find(
              (c) =>
                c.id === raw ||
                (c.slug && c.slug.toLowerCase() === raw.toLowerCase()) ||
                c.name.toLowerCase() === raw.toLowerCase()
            )
          : null;
      const isMissing = Boolean(raw && raw !== "__all__" && raw !== "__custom__" && !matched);
      const selectValue =
        raw === "__custom__" ? "__custom__" : matched ? matched.id : "__all__";
      return (
        <div className="space-y-1.5">
          <Select
            value={selectValue}
            onValueChange={(v) => onChange(v)}
          >
            <SelectTrigger data-testid={`category-link-${field.key}`}>
              <SelectValue placeholder="All products" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All products</SelectItem>
              {ordered.map(({ cat, isChild }) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {isChild ? `↳ ${cat.name}` : cat.name}
                </SelectItem>
              ))}
              {!stallGuide || raw === "__custom__" ? (
                <SelectItem value="__custom__">Custom link</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
          {isMissing ? (
            <p className="text-xs text-muted-foreground">
              The previously saved category was removed or renamed. This link falls back to All products.
            </p>
          ) : null}
        </div>
      );
    }

    case "category_pick": {
      return (
        <CategoryPicker
          liveWord={liveSiteNoun(themeCode)}
          mode="single"
          categories={categories}
          value={typeof value === "string" ? value : ""}
          onChangeSingle={(id) => onChange(id)}
          categoriesEndpoint={categoriesEndpoint}
          uploadEndpoint={uploadEndpoint}
          onCategoryCreated={onCategoryCreated}
        />
      );
    }

    case "category_list": {
      const f = field as ThemeFieldDefinition;
      const selectedIds = Array.isArray(value) ? (value as string[]) : [];
      const maxItems = f.maxItems ?? f.max ?? DEFAULT_CATEGORY_LIST_MAX;
      return (
        <CategoryPicker
          liveWord={liveSiteNoun(themeCode)}
          mode="multi"
          categories={categories}
          selectedIds={selectedIds}
          onChangeMulti={(ids) => onChange(ids)}
          maxItems={maxItems}
          categoriesEndpoint={categoriesEndpoint}
          uploadEndpoint={uploadEndpoint}
          onCategoryCreated={onCategoryCreated}
        />
      );
    }

    case "product_pick": {
      const selectedCategoryId = (contextValues.categoryId as string | undefined) || undefined;
      return (
        <ProductPicker
          liveWord={liveSiteNoun(themeCode)}
          mode="single"
          products={products}
          value={typeof value === "string" ? value : ""}
          onChangeSingle={(id) => onChange(id)}
          categoryId={selectedCategoryId}
          categories={categories}
          currency={currency}
          productsEndpoint={productsEndpoint}
          uploadEndpoint={uploadEndpoint}
          onProductCreated={onProductCreated}
        />
      );
    }

    case "product_multi": {
      const isStall = liveSiteNoun(themeCode) === "stall";
      const sampleHypeSet = new Set(["mila", "vera", "lola", "valentina"]);
      const rawSelected = Array.isArray(value)
        ? (value as string[])
        : typeof value === "string"
          ? value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      const selectedIds = isStall
        ? rawSelected.filter((id) => !sampleHypeSet.has(id.toLowerCase()))
        : rawSelected;
      const selectedCategoryId = (contextValues.categoryId as string | undefined) || undefined;
      const maxLimit = typeof field.max === "number" && field.max > 0 ? field.max : pickerLimit;
      const overrideKey = field.photoOverrideKey;
      const rawOverrides = overrideKey ? contextValues[overrideKey] : undefined;
      const photoOverrides =
        overrideKey && rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)
          ? (rawOverrides as Record<string, string>)
          : undefined;
      const shownCount = Number(
        typeof contextValues.count === "string" ? contextValues.count.trim() : contextValues.count
      );
      const hasOverflow =
        Number.isFinite(shownCount) && shownCount > 0 && selectedIds.length > shownCount;
      return (
        <div className="space-y-1.5">
          <ProductPicker
            liveWord={liveSiteNoun(themeCode)}
            mode="multi"
            products={products}
            selectedIds={selectedIds}
            onChange={(ids) => onChange(ids)}
            categoryId={selectedCategoryId}
            categories={categories}
            limit={maxLimit}
            enforceLimit={typeof field.max === "number" && field.max > 0}
            photoOverrides={photoOverrides}
            onPhotoOverrideChange={
              overrideKey && onSiblingChange
                ? (productId, url) => {
                    const next = { ...(photoOverrides ?? {}) };
                    if (url) next[productId] = url;
                    else delete next[productId];
                    onSiblingChange(overrideKey, next);
                  }
                : undefined
            }
            currency={currency}
            productsEndpoint={productsEndpoint}
            uploadEndpoint={uploadEndpoint}
            onProductCreated={onProductCreated}
          />
          {hasOverflow ? (
            <p className="text-[11px] text-[#7A6A58]" role="status">
              You chose {selectedIds.length} items, so only the first {shownCount} will show. Change Items shown to show more.
            </p>
          ) : null}
        </div>
      );
    }

    case "post_multi": {
      const selectedIds = Array.isArray(value) ? (value as string[]) : [];
      return <PostPicker storeId={storeId} selectedIds={selectedIds} onChange={(ids) => onChange(ids)} />;
    }

    case "select": {
      if (stallGuide?.enabled && field.key === "buttonStyle" && contextValues.stallPlanTier) {
          const tier: StallPlanTier =
            (contextValues.stallPlanTier as StallPlanTier) ?? "basic";
          return (
            <StallButtonTierPicker
              value={String(value ?? field.defaultValue ?? "pill")}
              tier={tier}
              buttonPack={contextValues.buttonPack === "mochi-cat" ? "mochi-cat" : "none"}
              onChange={(next) => {
                onChange(next);
                // Picking a plain style turns a cat-style pack off, so the two never fight.
                if (contextValues.buttonPack === "mochi-cat") onSiblingChange?.("buttonPack", "none");
              }}
              onPackChange={(pack) => onSiblingChange?.("buttonPack", pack)}
              onPreviewChange={(preview) =>
                onStallPreview?.(
                  preview
                    ? {
                        ...(preview.style ? { buttonStyle: preview.style } : {}),
                        ...(preview.pack ? { buttonPack: preview.pack } : {}),
                      }
                    : null
                )
              }
            />
          );
        }
      const rawOpts =
        "options" in field ? (field as ThemeFieldDefinition).options ?? [] : [];
      const opts = rawOpts.filter((o) => o.value !== "");
      const current = String(value ?? "");
      const allowed = new Set(opts.map((o) => o.value));
      const safeValue = current !== "" && allowed.has(current) ? current : "";
      return (
        <Select
          value={safeValue}
          onValueChange={(v) => onChange(v)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select…" />
          </SelectTrigger>
          <SelectContent>
            {opts.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    case "repeater": {
      const f = field as ThemeFieldDefinition;
      const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      return (
        <RepeaterField
          themeCode={themeCode}
          field={f}
          items={items}
          onChange={onChange}
          categories={categories}
          products={products}
          currency={currency}
          productsEndpoint={productsEndpoint}
          categoriesEndpoint={categoriesEndpoint}
          uploadEndpoint={uploadEndpoint}
          storeId={storeId}
          sectionId={sectionId}
          onCategoryCreated={onCategoryCreated}
          onProductCreated={onProductCreated}
        />
      );
    }

    default:
      return (
        <Input
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

/**
 * Renders a group of token fields (global design variables).
 */
/** A closed disclosure for the single colours under the colour sets in Theme settings. */
export function SingleColoursDisclosure({ count, children }: { count: number; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="border-t pt-3">
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-1 text-left text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={open}
        aria-controls="single-colours"
        onClick={() => setOpen((v) => !v)}
      >
        Change single colours
        <span className="ml-auto text-xs font-normal">{count} colours</span>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div id="single-colours" className="pt-4">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * The colour settings inside "Change single colours": the theme's own colours first, then a
 * "Buttons" group (main and second button fill and text). Buttons left on Auto keep the look
 * the theme shipped with; the group never shows unless the owner opens the fold.
 */
export function ColourTokenGroups({
  tokens,
  values,
  onChange,
  categories = [],
  products = [],
  uploadEndpoint,
  buttonLooks,
}: {
  tokens: ThemeTokenDefinition[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  categories?: { id: string; name: string }[];
  products?: PickerProduct[];
  uploadEndpoint?: string;
  /** The theme's own button looks (theme.buttonLooks): what Auto really is for each button. */
  buttonLooks?: ThemeDefinition["buttonLooks"];
}) {
  const isButton = (t: ThemeTokenDefinition) => (BUTTON_TOKEN_KEYS as readonly string[]).includes(t.key);
  const plain = tokens.filter((t) => !isButton(t));
  const buttons = tokens.filter(isButton);
  // Judge each pair on what its buttons will really use: the owner's pick for each half, and for
  // a half on Auto the colour the theme really uses (so one Custom half is checked against the real other half).
  const mainPair = effectiveButtonPair(buttonLooks, "main", values);
  const secondPair = effectiveButtonPair(buttonLooks, "second", values);
  // Themes without second-style buttons do not show the Second button fields (saved values are kept).
  const hasSecond = themeHasSecondButtons(buttonLooks);
  const mainOk = !mainPair.custom || isReadablePair(mainPair.fill, mainPair.text);
  const secondOk = !secondPair.custom || isReadablePair(secondPair.fill, secondPair.text);
  // Auto swatches show the real colour, not a stand-in.
  const mainAuto = autoButtonColours(buttonLooks, "main", values);
  const secondAuto = autoButtonColours(buttonLooks, "second", values);
  const autoHexOf: Record<string, string | undefined> = {
    buttonFill: mainAuto.fill,
    buttonText: mainAuto.text,
    button2Fill: secondAuto.fill,
    button2Text: secondAuto.text,
  };
  const withAuto = (list: ThemeTokenDefinition[]) =>
    list.map((t) => (autoHexOf[t.key] ? { ...t, autoSwatchHex: autoHexOf[t.key] } : t));
  const common = { values, categories, products, uploadEndpoint, onChange };
  return (
    <div className="space-y-6">
      {plain.length > 0 && <TokenFieldGroup tokens={plain} {...common} />}
      {buttons.length > 0 && (
        <div className="space-y-3 border-t pt-4" data-testid="theme-buttons-group">
          <div>
            <p className="text-sm font-semibold">Buttons</p>
            <p className="text-[11px] text-muted-foreground">
              Leave these on Auto to keep your theme&apos;s button look. Each button can also have its own colour under its text.
            </p>
          </div>
          {/* Each pair is followed by its own warning, so it is clear which button is hard to read. */}
          <TokenFieldGroup tokens={withAuto(buttons.filter((t) => t.key.startsWith("button") && !t.key.startsWith("button2")))} singleColumn {...common} />
          {!mainOk && (
            <p className="text-[11px] text-amber-800" role="status" data-testid="theme-buttons-warning-main">
              Main button: {LOW_CONTRAST_WARNING.charAt(0).toLowerCase() + LOW_CONTRAST_WARNING.slice(1)}
            </p>
          )}
          {hasSecond && (
            <TokenFieldGroup tokens={withAuto(buttons.filter((t) => t.key.startsWith("button2")))} singleColumn {...common} />
          )}
          {hasSecond && !secondOk && (
            <p className="text-[11px] text-amber-800" role="status" data-testid="theme-buttons-warning-second">
              Second button: {LOW_CONTRAST_WARNING.charAt(0).toLowerCase() + LOW_CONTRAST_WARNING.slice(1)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function TokenFieldGroup({
  tokens,
  values,
  onChange,
  categories = [],
  products = [],
  uploadEndpoint,
  singleColumn = false,
  stallTier,
  onStallPreview,
}: {
  /** A stall's plan tier: opens the button picker for the right plan. */
  stallTier?: StallPlanTier;
  onStallPreview?: (preview: Record<string, string> | null) => void;
  tokens: ThemeTokenDefinition[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  categories?: { id: string; name: string }[];
  products?: PickerProduct[];
  uploadEndpoint?: string;
  /** One field per row (the narrow settings column), instead of two. */
  singleColumn?: boolean;
}) {
  return (
    <div className={`grid grid-cols-1 gap-x-6 gap-y-4 ${singleColumn ? "" : "md:grid-cols-2"}`}>
      {tokens
        // The picker sets the button pack itself, so it has no separate dropdown.
        .filter((token) => !(stallTier && token.key === "buttonPack"))
        .map((token) => (
        <div key={token.key} className={`space-y-1.5 ${token.type === "font" ? "md:col-span-2" : ""}`}>
          <Label className="text-sm font-medium">{token.label}</Label>
          {token.helpText && (
            <p className="text-[11px] text-muted-foreground">{token.helpText}</p>
          )}
          <FieldInput
            field={token}
            value={values[token.key] ?? token.defaultValue}
            categories={categories}
            products={products}
            contextValues={stallTier ? { ...values, stallPlanTier: stallTier } : values}
            uploadEndpoint={uploadEndpoint}
            sectionId="tokens"
            onChange={(v) => onChange(token.key, v)}
            onSiblingChange={onChange}
            onStallPreview={onStallPreview}
          />
        </div>
      ))}
    </div>
  );
}

/** Groups fields into rows: consecutive pairable fields share one row, everything else takes a full row. */
function toFieldRows(fields: ThemeFieldDefinition[]): ThemeFieldDefinition[][] {
  const rows: ThemeFieldDefinition[][] = [];
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    const next = fields[i + 1];
    if (isPairableField(field) && next && isPairableField(next)) {
      rows.push([field, next]);
      i++;
    } else {
      rows.push([field]);
    }
  }
  return rows;
}

function hexOf(value: unknown): string | undefined {
  return parseHex(value) ? String(value).trim() : undefined;
}

/** Tracks whether this panel is wide enough for two columns. Desktop side panel only (lg and up); phones stay one column. */
function useTwoColumnFit() {
  const ref = React.useRef<HTMLDivElement>(null);
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const update = () =>
      setWide(desktop.matches && el.getBoundingClientRect().width >= TWO_COLUMN_MIN_PANEL_WIDTH);
    update();
    desktop.addEventListener("change", update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => {
      desktop.removeEventListener("change", update);
      observer?.disconnect();
    };
  }, []);
  return { ref, wide };
}

/**
 * Renders all fields for one part. At most MAX_VISIBLE_PART_CONTROLS controls show on open;
 * the rest sit behind one "More options" line. An error or a preview click opens the line.
 */
/**
 * Small hint button: 28px tall visually, with an invisible 44px-high tap area
 * (8px above and below) so it meets touch-target size on phones without a heavy row.
 */
const SAMPLE_ACTION_BUTTON_CLASS =
  "relative h-7 shrink-0 gap-1 px-2 text-[11px] font-medium after:absolute after:inset-x-0 after:-inset-y-2 after:content-['']";

export function SectionFieldGroup({
  section,
  values,
  onChange,
  onReset,
  categories = [],
  categoriesLoaded = false,
  products = [],
  uploadEndpoint,
  storeId,
  tokenValues,
  currency = "GBP",
  productsEndpoint,
  categoriesEndpoint,
  onCategoryCreated,
  onProductCreated,
  errorPaths = [],
  focus = null,
  themeCode = "",
}: {
  section: ThemeSectionDefinition;
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  onReset?: () => void;
  categories?: PickerCategory[];
  /** True once the store's categories have loaded, so an empty list really means none. */
  categoriesLoaded?: boolean;
  products?: PickerProduct[];
  uploadEndpoint?: string;
  storeId?: string;
  tokenValues?: Record<string, unknown>;
  /** Store currency, shown on product prices in the picker. */
  currency?: string;
  /** Owner product search & create endpoint for the picker. */
  productsEndpoint?: string;
  /** Owner category create endpoint for the picker. */
  categoriesEndpoint?: string;
  onCategoryCreated?: (category: PickerCategory) => void;
  onProductCreated?: (product: PickerProduct) => void;
  /** Validation error paths; an error behind a closed line opens it. */
  errorPaths?: string[];
  /** A preview click target: opens its row and "More options" when needed. */
  focus?: { sectionId: string; repeaterKey?: string; blockIndex?: number; fieldKey?: string; nonce: number } | null;
  /** Accepted for the admin editor. Simple/Advanced no longer exists, so it is ignored. */
  editorMode?: EditorMode;
  mode?: EditorMode;
  /** Active theme code, used to scope sample-word hints and overrides. */
  themeCode?: string;
}) {
  const w = useSiteWords();
  const showToggle = section.supportsToggle !== false;
  const isEnabled =
    values.enabled !== undefined
      ? Boolean(values.enabled)
      : section.defaultEnabled !== false;
  const { ref: panelRef, wide } = useTwoColumnFit();

  // The section's "Number of products", falling back to its default when unset.
  const limitField = section.fields.find((f) => f.key === "limit");
  const limitRaw = values.limit ?? limitField?.defaultValue;
  const pickerLimit = typeof limitRaw === "number" ? limitRaw : Number(limitRaw);
  const safePickerLimit = Number.isFinite(pickerLimit) && pickerLimit > 0 ? pickerLimit : null;

  // Which product-picker fields show follows the key this section really uses:
  // `sourceType` (shared builder) or `source` (Beauty Klub shelves).
  function shouldRenderField(fieldKey: string): boolean {
    return isSectionFieldVisible(section.fields, values, fieldKey);
  }

  const hasStoreNameField = section.fields.some(isOwnerHiddenField);
  const visible = section.fields.filter(
    (field) =>
      !field.isButtonColourField &&
      !field.isSectionColourField &&
      shouldRenderField(field.key) &&
      !isOwnerHiddenField(field) &&
      isFieldVisibleByCondition(field, values)
  );
  const { main, more } = splitPartFields(
    visible,
    section.showAllFields ? visible.length : MAX_VISIBLE_PART_CONTROLS - (showToggle ? 1 : 0)
  );

  const focusHere = focus && focus.sectionId === section.id ? focus : null;
  const [moreOpen, setMoreOpen] = React.useState(false);

  // An error or a preview click on a field behind "More options" opens the line.
  const errorKey = errorPaths.join("|");
  React.useEffect(() => {
    const errorInMore = more.some((f) => errorPaths.some((p) => pathSegments(p).includes(f.key)));
    const focusInMore =
      !!focusHere && focusHere.repeaterKey === undefined && more.some((f) => f.key === focusHere.fieldKey);
    if (errorInMore || focusInMore) setMoreOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorKey, focusHere?.nonce]);

  const sectionContext = { ...values, id: section.id, type: section.type };
  const sampleStateOf = (field: ThemeFieldDefinition, value: unknown = values[field.key] ?? field.defaultValue) =>
    field.type === "text" ||
    field.type === "textarea" ||
    field.type === "richtext" ||
    field.type === "repeater"
      ? getLiveSampleFieldState(themeCode, section.type, section.id, field.key, value, sectionContext)
      : null;
  // A field behind the closed "More options" line that still holds unconfirmed sample words.
  const moreHasSample = more.some((f) => isUnconfirmedSample(sampleStateOf(f)));

  function renderField(field: ThemeFieldDefinition) {
    const currentVal = values[field.key] ?? field.defaultValue;
    const liveSampleState = sampleStateOf(field, currentVal);
    const liveSampleHint = liveSampleState?.text ?? null;
    // Goes through onChange, so the editor's own undo/redo history records it.
    const setSampleWordsKept = (keep: boolean) =>
      onChange("_confirmedSamples", toggleConfirmedSample(values, field.key, keep));
    const staticHint = field.hint || field.helpText;
    // If the owner typed non-sample text or confirmed the sample words, suppress a static "Sample words." hint.
    const isConfirmed =
      Array.isArray(values._confirmedSamples) &&
      (values._confirmedSamples as string[]).includes(field.key);
    const suppressStaticSampleHint =
      !liveSampleHint &&
      (isConfirmed || Boolean(String(currentVal ?? "").trim())) &&
      typeof staticHint === "string" &&
      staticHint.startsWith("Sample words.");
    const hint = liveSampleHint || (suppressStaticSampleHint ? undefined : staticHint);
    const hintBlock = liveSampleState ? (
      <div
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5"
        data-testid={`sample-hint-${section.id}-${field.key}`}
        data-sample-state={
          liveSampleState.kind === "confirmed"
            ? "confirmed"
            : liveSampleState.canConfirm
              ? "sample"
              : "claim"
        }
      >
        <p
          className="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground"
          aria-live="polite"
        >
          {liveSampleState.text}
        </p>
        {liveSampleState.kind === "confirmed" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSampleWordsKept(false)}
            data-testid={`undo-sample-${section.id}-${field.key}`}
            className={SAMPLE_ACTION_BUTTON_CLASS}
          >
            <Undo2 className="h-3 w-3" aria-hidden="true" />
            Undo
          </Button>
        ) : liveSampleState.canConfirm ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSampleWordsKept(true)}
            data-testid={`confirm-sample-${section.id}-${field.key}`}
            className={SAMPLE_ACTION_BUTTON_CLASS}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            Use these words
          </Button>
        ) : null}
      </div>
    ) : (
      hint && <p className="text-[11px] text-muted-foreground">{hint}</p>
    );
    if (field.type === "boolean") {
      return (
        <div key={field.key} className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor={`sw-${section.id}-${field.key}`} className="text-sm font-medium">{field.label}</Label>
            {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
          </div>
          <Switch
            id={`sw-${section.id}-${field.key}`}
            aria-label={field.label}
            className="shrink-0"
            checked={Boolean(values[field.key] ?? field.defaultValue)}
            onCheckedChange={(checked) => onChange(field.key, checked)}
          />
        </div>
      );
    }
    if (field.type === "repeater") {
      return (
        <div key={field.key} className="space-y-1.5 mb-4">
          <Label className="text-sm font-medium">{field.label}</Label>
          {hintBlock}
          <RepeaterField
            themeCode={themeCode}
            field={field}
            items={Array.isArray(values[field.key]) ? (values[field.key] as Record<string, unknown>[]) : []}
            onChange={(v) => onChange(field.key, v)}
            categories={categories}
            products={products}
            currency={currency}
            productsEndpoint={productsEndpoint}
            categoriesEndpoint={categoriesEndpoint}
            uploadEndpoint={uploadEndpoint}
            storeId={storeId}
            sectionId={section.id}
            errorPaths={errorPaths}
            focus={focusHere}
            onCategoryCreated={onCategoryCreated}
            onProductCreated={onProductCreated}
            isSampleItem={
              isUnconfirmedSample(liveSampleState)
                ? (item) => isLiveSampleListItem(themeCode, section.type, section.id, field.key, item, sectionContext)
                : undefined
            }
          />
        </div>
      );
    }
    return (
      <div key={field.key} className="space-y-1.5 mb-4 min-w-0">
        <Label className="text-sm font-medium">{field.label}</Label>
        {hintBlock}
        <FieldInput
          themeCode={themeCode}
          field={field}
          value={values[field.key] ?? field.defaultValue}
          categories={categories}
          products={products}
          contextValues={values}
          tokenValues={tokenValues}
          uploadEndpoint={uploadEndpoint}
          storeId={storeId}
          sectionId={section.id}
          currency={currency}
          productsEndpoint={productsEndpoint}
          categoriesEndpoint={categoriesEndpoint}
          pickerLimit={safePickerLimit}
          onCategoryCreated={onCategoryCreated}
          onProductCreated={onProductCreated}
          onChange={(v) => onChange(field.key, v)}
          onSiblingChange={field.photoOverrideKey ? onChange : undefined}
        />
        {field.buttonColour && (
          <ButtonColourControl
            labelKey={field.key}
            values={values}
            idPrefix={section.id}
            onChange={onChange}
            defaults={{ fill: hexOf(tokenValues?.accent), text: hexOf(tokenValues?.accentText) }}
          />
        )}
        {showSampleCirclesNotice(
          section,
          values,
          field.key,
          categoriesLoaded,
          categories.filter((c) => c.active !== false).length
        ) && (
          <p
            className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-relaxed text-amber-900"
            data-testid="sample-circles-notice"
            role="status"
          >
            {SAMPLE_CIRCLES_NOTICE}{" "}
            <a
              href="/dashboard/categories"
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
            >
              Add categories to your products
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            , or choose My own list.
          </p>
        )}
      </div>
    );
  }

  function renderFieldList(fields: ThemeFieldDefinition[]) {
    return toFieldRows(fields).map((row) =>
      row.length === 2 && wide ? (
        <div key={row[0].key} className="grid grid-cols-2 gap-x-3">
          {renderField(row[0])}
          {renderField(row[1])}
        </div>
      ) : (
        row.map((field) => renderField(field))
      )
    );
  }

  return (
    <div ref={panelRef} className="space-y-4 min-w-0">
      {showToggle && (
        <>
          <div className="flex items-center justify-between">
            <Label htmlFor={`sw-${section.id}-enabled`} className="text-sm font-medium">Show this part</Label>
            <Switch
              id={`sw-${section.id}-enabled`}
              checked={isEnabled}
              onCheckedChange={(checked) => onChange("enabled", checked)}
            />
          </div>
          <Separator />
        </>
      )}

      {sectionShowsProjects(themeCode, section.id) && <ManageProjectsLink />}

      <div className={showToggle && !isEnabled ? "opacity-40 pointer-events-none" : ""}>
        {hasStoreNameField && (
          <p className="mb-4 text-[11px] text-muted-foreground" data-testid="editor-store-name-link">
            Your {w.site} name is set in{" "}
            <a href="/dashboard/settings/brand" className="font-medium text-foreground underline underline-offset-4">
              Brand and logo
            </a>
            .
          </p>
        )}
        {renderFieldList(main)}
        {supportsSectionColours(section) && (() => {
          const legacyKeys = legacySectionColourKeys(section);
          const rawStyle =
            values.sectionStyle && typeof values.sectionStyle === "object"
              ? (values.sectionStyle as { backgroundColor?: string; textColor?: string })
              : undefined;
          const legacyRead = readSectionColours(values, {
            includeLegacy: true,
            bgKey: legacyKeys.bgKey,
            textKey: legacyKeys.textKey,
          });
          // Only show a legacy flat value if it was explicitly changed from empty/unset
          // (or when the user already has a saved sectionStyle).
          const bgVal =
            rawStyle?.backgroundColor !== undefined
              ? String(rawStyle.backgroundColor)
              : legacyKeys.bgKey && typeof values[legacyKeys.bgKey] === "string" && values[legacyKeys.bgKey] !== section.fields.find((f) => f.key === legacyKeys.bgKey)?.defaultValue
                ? String(values[legacyKeys.bgKey])
                : legacyRead.backgroundColor && !section.fields.find((f) => f.key === legacyKeys.bgKey)?.defaultValue
                  ? legacyRead.backgroundColor
                  : "";
          const fgVal =
            rawStyle?.textColor !== undefined
              ? String(rawStyle.textColor)
              : legacyKeys.textKey && typeof values[legacyKeys.textKey] === "string" && values[legacyKeys.textKey] !== section.fields.find((f) => f.key === legacyKeys.textKey)?.defaultValue
                ? String(values[legacyKeys.textKey])
                : legacyRead.textColor && !section.fields.find((f) => f.key === legacyKeys.textKey)?.defaultValue
                  ? legacyRead.textColor
                  : "";
          return (
            <div className="mb-4">
              <SectionColourControl
                idPrefix={section.id}
                backgroundColor={bgVal}
                textColor={fgVal}
                fallbackBg={hexOf(tokenValues?.background)}
                fallbackFg={hexOf(tokenValues?.text)}
                onChange={(next) => {
                  const nextBg = (next.backgroundColor ?? "").trim();
                  const nextFg = (next.textColor ?? "").trim();
                  const nextStyle =
                    nextBg || nextFg
                      ? {
                          ...(nextBg ? { backgroundColor: nextBg } : {}),
                          ...(nextFg ? { textColor: nextFg } : {}),
                        }
                      : undefined;
                  onChange("sectionStyle", nextStyle);
                  if (legacyKeys.bgKey) onChange(legacyKeys.bgKey, nextBg || (section.fields.find((f) => f.key === legacyKeys.bgKey)?.defaultValue ?? ""));
                  if (legacyKeys.textKey) onChange(legacyKeys.textKey, nextFg || (section.fields.find((f) => f.key === legacyKeys.textKey)?.defaultValue ?? ""));
                }}
                onReset={() => {
                  onChange("sectionStyle", undefined);
                  if (legacyKeys.bgKey) onChange(legacyKeys.bgKey, section.fields.find((f) => f.key === legacyKeys.bgKey)?.defaultValue ?? "");
                  if (legacyKeys.textKey) onChange(legacyKeys.textKey, section.fields.find((f) => f.key === legacyKeys.textKey)?.defaultValue ?? "");
                }}
              />
            </div>
          );
        })()}
        {more.length > 0 && (
          <div className="border-t pt-3">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-1 text-left text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={moreOpen}
              aria-controls={`more-${section.id}`}
              onClick={() => setMoreOpen((v) => !v)}
            >
              More options
              {!moreOpen && moreHasSample && (
                <span className="ml-auto">
                  <SampleWordsMarker />
                </span>
              )}
              {moreOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
            {moreOpen && (
              <div id={`more-${section.id}`} className="pt-3">
                {renderFieldList(more)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
