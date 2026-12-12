"use client";

import React from "react";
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
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ExternalLink, Plus, RotateCcw, Trash2 } from "lucide-react";
import type {
  ThemeFieldDefinition,
  ThemeTokenDefinition,
  ThemeSectionDefinition,
} from "@/lib/themes/types";
import { ImageUploadField } from "./ImageUploadField";
import { ProductPicker, type PickerProduct } from "./ProductPicker";
import { isSectionFieldVisible } from "@/lib/themes/productSourceVisibility";
import { LinkPicker } from "./LinkPicker";
import { SAMPLE_CIRCLES_NOTICE, showSampleCirclesNotice } from "@/lib/theme-editor/sampleCirclesNotice";
import { filterSectionFields, isOwnerHiddenField, type EditorMode } from "@/lib/themes/fieldFiltering";
import {
  BUTTON_STYLE_OPTIONS,
  getFontOptionsForValue,
  resolveTokenColorDisplay,
} from "@/lib/themes/tokenFieldMeta";

/**
 * A list field (repeater) shown as closed rows. Only one row is open at a time.
 * The main item fields (first four) show when a row opens; the rest sit behind "More options".
 */
function RepeaterField({
  field,
  items,
  onChange,
  categories,
  products,
  currency,
  productsEndpoint,
  uploadEndpoint,
  sectionId,
}: {
  field: ThemeFieldDefinition;
  items: Record<string, unknown>[];
  onChange: (val: unknown) => void;
  categories: { id: string; name: string }[];
  products: PickerProduct[];
  currency: string;
  productsEndpoint?: string;
  uploadEndpoint?: string;
  sectionId: string;
}) {
  const itemFields = field.itemFields ?? [];
  const maxItems = field.maxItems ?? 20;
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

  const mainFields = itemFields.slice(0, 4);
  const extraFields = itemFields.slice(4);

  const updateItem = (index: number, key: string, val: unknown) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [key]: val };
    onChange(updated);
  };

  const addItem = () => {
    const emptyItem: Record<string, unknown> = {};
    for (const sub of itemFields) {
      emptyItem[sub.key] = sub.defaultValue ?? "";
    }
    addedRef.current = true;
    onChange([...items, emptyItem]);
  };

  const removeItem = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
    setOpenIndex(null);
    setMoreOpen(false);
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const updated = [...items];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    onChange(updated);
    setOpenIndex(target);
  };

  const titleOf = (item: Record<string, unknown>, idx: number) => {
    const text = itemFields.find(
      (sub) => (sub.type === "text" || sub.type === "textarea") && String(item[sub.key] ?? "").trim()
    );
    return text ? String(item[text.key]).trim() : `Item ${idx + 1}`;
  };

  const picOf = (item: Record<string, unknown>) => {
    const img = itemFields.find((sub) => sub.type === "image" && String(item[sub.key] ?? "").trim());
    return img ? String(item[img.key]) : null;
  };

  const renderSub = (sub: ThemeFieldDefinition | ThemeTokenDefinition, item: Record<string, unknown>, idx: number) =>
    sub.type === "boolean" ? (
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
        <Label className="text-xs">{sub.label}</Label>
        <FieldInput
          field={sub}
          value={item[sub.key]}
          categories={categories}
          products={products}
          currency={currency}
          productsEndpoint={productsEndpoint}
          uploadEndpoint={uploadEndpoint}
          sectionId={`${sectionId}_${field.key}_${idx}`}
          compact={true}
          onChange={(v) => updateItem(idx, sub.key, v)}
        />
      </div>
    );

  return (
    <div className="space-y-2">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        const pic = picOf(item);
        const bodyId = `rep-${sectionId}-${field.key}-${idx}`;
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
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{titleOf(item, idx)}</span>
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
                aria-label={`Move ${titleOf(item, idx)} up`}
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
                aria-label={`Move ${titleOf(item, idx)} down`}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 sm:h-8 sm:w-8"
                onClick={() => removeItem(idx)}
                aria-label={`Remove ${titleOf(item, idx)}`}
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
  pickerLimit = null,
}: {
  field: ThemeFieldDefinition | ThemeTokenDefinition;
  value: unknown;
  onChange: (val: unknown) => void;
  categories?: { id: string; name: string }[];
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
  /** Owner product search endpoint for the picker. */
  productsEndpoint?: string;
  /** The section's "Number of products", used by the product picker hint. */
  pickerLimit?: number | null;
}) {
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
          <SelectTrigger className="w-full max-w-[260px]" data-testid={`token-font-${field.key}`}>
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
        />
      );

    case "url":
      if (storeId) {
        return (
          <LinkPicker
            storeId={storeId}
            value={String(value ?? "")}
            onChange={(next) => onChange(typeof next === "string" ? next : next.url)}
            valueMode="url"
            placeholder={placeholder || "Choose a page, category, product, or web address"}
          />
        );
      }
      return (
        <Input
          type="url"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || "https://… or /collections/all"}
        />
      );

    case "number":
      return (
        <Input
          type="number"
          value={value !== undefined && value !== null ? String(value) : ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          placeholder={placeholder}
          min={"min" in field ? (field as ThemeFieldDefinition).min : undefined}
          max={"max" in field ? (field as ThemeFieldDefinition).max : undefined}
          step={"step" in field ? (field as ThemeFieldDefinition).step : undefined}
        />
      );

    case "color": {
      const colorInfo = resolveTokenColorDisplay(
        value,
        field.defaultValue,
        tokenValues ? { ...contextValues, ...tokenValues } : contextValues
      );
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
                {colorInfo.autoLabel}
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
                className="w-full max-w-[160px] font-mono text-xs"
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
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }

    case "product_multi": {
      const selectedIds = Array.isArray(value) ? (value as string[]) : [];
      const selectedCategoryId = (contextValues.categoryId as string | undefined) || undefined;
      return (
        <ProductPicker
          products={products}
          selectedIds={selectedIds}
          onChange={(ids) => onChange(ids)}
          categoryId={selectedCategoryId}
          limit={pickerLimit}
          currency={currency}
          productsEndpoint={productsEndpoint}
        />
      );
    }

    case "select": {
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
          field={f}
          items={items}
          onChange={onChange}
          categories={categories}
          products={products}
          currency={currency}
          productsEndpoint={productsEndpoint}
          uploadEndpoint={uploadEndpoint}
          sectionId={sectionId}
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
export function TokenFieldGroup({
  tokens,
  values,
  onChange,
  categories = [],
  products = [],
  uploadEndpoint,
}: {
  tokens: ThemeTokenDefinition[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  categories?: { id: string; name: string }[];
  products?: PickerProduct[];
  uploadEndpoint?: string;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
      {tokens.map((token) => (
        <div key={token.key} className="space-y-1.5">
          <Label className="text-sm font-medium">{token.label}</Label>
          {token.helpText && (
            <p className="text-[11px] text-muted-foreground">{token.helpText}</p>
          )}
          <FieldInput
            field={token}
            value={values[token.key] ?? token.defaultValue}
            categories={categories}
            products={products}
            contextValues={values}
            uploadEndpoint={uploadEndpoint}
            sectionId="tokens"
            onChange={(v) => onChange(token.key, v)}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Renders all fields for a single section, including an optional enabled toggle.
 */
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
  editorMode = "advanced",
  mode,
}: {
  section: ThemeSectionDefinition;
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  onReset?: () => void;
  categories?: { id: string; name: string }[];
  /** True once the store's categories have loaded, so an empty list really means none. */
  categoriesLoaded?: boolean;
  products?: PickerProduct[];
  uploadEndpoint?: string;
  storeId?: string;
  tokenValues?: Record<string, unknown>;
  /** Store currency, shown on product prices in the picker. */
  currency?: string;
  /** Owner product search endpoint for the picker. */
  productsEndpoint?: string;
  editorMode?: EditorMode;
  /** Alias for editorMode ("simple" hides advanced fields). */
  mode?: EditorMode;
}) {
  const activeMode = mode ?? editorMode;
  const showToggle = section.supportsToggle !== false;
  const isEnabled =
    values.enabled !== undefined
      ? Boolean(values.enabled)
      : section.defaultEnabled !== false;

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
  const filtered = filterSectionFields(
    section.fields.filter((field) => shouldRenderField(field.key) && !isOwnerHiddenField(field)),
    values,
    activeMode
  );

  return (
    <div className="space-y-4">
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

      <div className={showToggle && !isEnabled ? "opacity-40 pointer-events-none" : ""}>
        {hasStoreNameField && (
          <p className="mb-4 text-[11px] text-muted-foreground" data-testid="editor-store-name-link">
            Your store name is set in{" "}
            <a href="/dashboard/settings/brand" className="font-medium text-foreground underline underline-offset-4">
              Brand and logo
            </a>
            .
          </p>
        )}
        {filtered.visible.map((field) => {
          const hint = field.hint || field.helpText;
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
          return (
            <div key={field.key} className="space-y-1.5 mb-4">
              <Label className="text-sm font-medium">{field.label}</Label>
              {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
              <FieldInput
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
                pickerLimit={safePickerLimit}
                onChange={(v) => onChange(field.key, v)}
              />
              {showSampleCirclesNotice(section, values, field.key, categoriesLoaded, categories.length) && (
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
        })}
      </div>
    </div>
  );
}
