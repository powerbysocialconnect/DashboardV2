"use client";

import { useEffect, useMemo, useState } from "react";
import { useWatch, type Control, type UseFormSetError } from "react-hook-form";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { ui } from "@/components/dashboard/dashboard-shell";
import { CountrySelect } from "@/components/dashboard/shipping/CountrySelect";
import { readPricesIncludeVat } from "@/lib/stores/brandSettings";
import { htmlToPlainText } from "@/lib/products/sanitizeProductHtml";
import {
  INVENTORY_POLICIES,
  PRODUCT_FIELD_DEFAULTS,
  PRODUCT_FIELD_LABELS,
  PRODUCT_STATUSES,
  PRODUCT_TYPES,
  PRODUCT_VISIBILITIES,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
  TAX_CLASSES,
  buildSeoSnippet,
  isValidGtin,
  marginPercent,
  productFieldsSchema,
  type ProductFields,
} from "@/lib/products/productFields";

/**
 * Form-side shape of the product fields v2. Values stay loose here (text inputs hand back strings);
 * `validateProductFields` runs the real `productFieldsSchema` on submit.
 */
export const productFieldsFormShape = {
  status: z.string(),
  visibility: z.string(),
  product_type: z.string(),
  handle: z.string().optional(),
  sale_price: z.any(),
  sale_starts_at: z.string().optional(),
  sale_ends_at: z.string().optional(),
  cost_per_item: z.any(),
  tax_class: z.string(),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  track_inventory: z.boolean(),
  inventory_policy: z.string(),
  low_stock_threshold: z.any(),
  brand: z.string().optional(),
  tags: z.array(z.string()),
  meta_title: z.string().optional(),
  meta_description: z.string().optional(),
  shipping_profile_id: z.string().optional(),
  parcel_preset_id: z.string().optional(),
  weight: z.any(),
  hs_code: z.string().optional(),
  country_of_origin: z.string().optional(),
};

export const PRODUCT_FIELDS_FORM_DEFAULTS = {
  ...PRODUCT_FIELD_DEFAULTS,
  shipping_profile_id: "",
  parcel_preset_id: "",
  weight: "",
  hs_code: "",
  country_of_origin: "",
} as Record<string, any>;

/** Shipping columns for the products insert/update. Digital products leave them alone. */
export function validateProductShipping(
  values: Record<string, any>,
  setError: UseFormSetError<any>
): Record<string, any> | null {
  if (values.product_type === "digital") return {};
  const hs = String(values.hs_code ?? "").trim();
  const origin = String(values.country_of_origin ?? "").trim().toUpperCase();
  const weightRaw = values.weight === "" || values.weight === null || values.weight === undefined ? null : Number(values.weight);
  let ok = true;
  if (hs && !/^[0-9]{6,10}$/.test(hs)) {
    setError("hs_code" as any, { type: "validate", message: "Use 6 to 10 digits" });
    ok = false;
  }
  if (origin && !/^[A-Z]{2}$/.test(origin)) {
    setError("country_of_origin" as any, { type: "validate", message: "Use a 2-letter country code, e.g. GB" });
    ok = false;
  }
  if (weightRaw !== null && (!Number.isFinite(weightRaw) || weightRaw < 0)) {
    setError("weight" as any, { type: "validate", message: "Enter a weight of 0 or more" });
    ok = false;
  }
  if (!ok) return null;
  return {
    shipping_profile_id: values.shipping_profile_id || null,
    parcel_preset_id: values.parcel_preset_id || null,
    weight: weightRaw,
    hs_code: hs || null,
    country_of_origin: origin || null,
  };
}

/** Form defaults for the shipping fields from a loaded product row. */
export function shippingFromRow(row: Record<string, any>) {
  return {
    shipping_profile_id: row.shipping_profile_id ?? "",
    parcel_preset_id: row.parcel_preset_id ?? "",
    weight: row.weight ?? "",
    hs_code: row.hs_code ?? "",
    country_of_origin: row.country_of_origin ?? "",
  };
}

const FIELD_NAMES = new Set(Object.keys(productFieldsFormShape).concat("price"));

/**
 * Runs the shared product fields schema and puts each problem on its form field.
 * Returns the parsed values, or null when something needs fixing.
 */
export function validateProductFields(
  values: Record<string, any>,
  setError: UseFormSetError<any>
): ProductFields | null {
  const input: Record<string, any> = { price: values.price };
  for (const key of Object.keys(productFieldsFormShape)) input[key] = values[key];
  const parsed = productFieldsSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues) {
    const name = String(issue.path[0] ?? "");
    if (FIELD_NAMES.has(name)) setError(name as any, { type: "validate", message: issue.message });
  }
  return null;
}

/** True when the database refused a handle that another product already uses. */
export function isHandleConflict(error: { code?: string; message?: string; details?: string } | null | undefined) {
  if (!error) return false;
  const text = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return error.code === "23505" && text.includes("handle");
}

export const HANDLE_TAKEN_MESSAGE = "That URL is already used by another product";

type CategoryOption = { id: string; name: string };

function numberInputProps(field: { value: any; onChange: (v: any) => void; onBlur: () => void; name: string }) {
  return {
    name: field.name,
    onBlur: field.onBlur,
    value: field.value ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => field.onChange(e.target.value),
  };
}

function TagsInput({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const tags = value || [];

  const add = (raw: string) => {
    const tag = raw.trim().slice(0, 50);
    if (!tag) return;
    if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    onChange([...tags, tag]);
  };

  return (
    <div className="space-y-2">
      <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-[#E5E0DA] bg-white px-3 py-2">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#F5F3F1] py-1 pl-3 text-sm text-[#141312]"
          >
            <span className="min-w-0 break-words">{tag}</span>
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-full hover:text-destructive"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            if (next.endsWith(",")) {
              add(next.slice(0, -1));
              setDraft("");
            } else {
              setDraft(next);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
              setDraft("");
            } else if (e.key === "Backspace" && draft === "" && tags.length > 0) {
              onChange(tags.slice(0, -1));
            }
          }}
          onBlur={() => {
            add(draft);
            setDraft("");
          }}
          placeholder={tags.length === 0 ? "Type a tag and press Enter" : "Add another"}
          className="h-9 min-w-[8rem] flex-1 bg-transparent text-sm outline-none placeholder:text-[#8A857F]"
        />
      </div>
      <p className={`text-xs ${ui.muted}`}>Press Enter or comma to add a tag.</p>
    </div>
  );
}

/**
 * Sidebar cards for the Add and Edit product pages: status and visibility, pricing, inventory
 * and organisation. `price`, `compare_at_price`, `stock_quantity` and `category_ids` keep the
 * names the pages already use.
 */
export function ProductFieldsCards({
  control,
  supabase,
  storeId,
  categories,
  stockLockedByVariants,
}: {
  control: Control<any>;
  supabase: SupabaseClient;
  storeId: string;
  categories: CategoryOption[];
  stockLockedByVariants: boolean;
}) {
  const price = useWatch({ control, name: "price" });
  const cost = useWatch({ control, name: "cost_per_item" });
  const barcode = useWatch({ control, name: "barcode" }) as string | undefined;
  const trackInventory = useWatch({ control, name: "track_inventory" }) as boolean | undefined;
  const [brands, setBrands] = useState<string[]>([]);
  // Off until the owner turns on "My prices include VAT" in Settings; a failed read stays off.
  const [pricesIncludeVat, setPricesIncludeVat] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("stores").select("branding").eq("id", storeId).maybeSingle();
      if (!cancelled) setPricesIncludeVat(readPricesIncludeVat(data?.branding));
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, storeId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("products")
        .select("brand")
        .eq("store_id", storeId)
        .not("brand", "is", null)
        .limit(500);
      if (cancelled) return;
      const distinct = Array.from(new Set((data || []).map((r: any) => String(r.brand).trim()).filter(Boolean)));
      distinct.sort((a, b) => a.localeCompare(b));
      setBrands(distinct);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, storeId]);

  const costNumber = cost === "" || cost === null || cost === undefined ? null : Number(cost);
  const margin = marginPercent(Number(price), costNumber !== null && Number.isFinite(costNumber) ? costNumber : null);
  const barcodeError =
    barcode && barcode.trim() !== "" && !isValidGtin(barcode.trim())
      ? "Not a valid GTIN / EAN / UPC (check the last digit)"
      : null;

  return (
    <>
      {/* Status and visibility */}
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>Status and visibility</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField
            control={control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PRODUCT_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {PRODUCT_FIELD_LABELS.status[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="visibility"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Visibility</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PRODUCT_VISIBILITIES.map((v) => (
                      <SelectItem key={v} value={v}>
                        {PRODUCT_FIELD_LABELS.visibility[v]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="product_type"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Product type</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {PRODUCT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {PRODUCT_FIELD_LABELS.product_type[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {field.value === "digital" && (
                  <p className={`text-xs ${ui.muted}`}>Digital products don&apos;t need shipping.</p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
        </CardContent>
      </Card>

      {/* Pricing */}
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>Pricing</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField
            control={control}
            name="price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Price</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" min="0" placeholder="0.00" className={ui.input} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="compare_at_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Compare-at price</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className={ui.input}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="sale_price"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Sale price</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className={ui.input}
                    {...numberInputProps(field)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <FormField
              control={control}
              name="sale_starts_at"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={ui.label}>Starts</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" className={ui.input} {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={control}
              name="sale_ends_at"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={ui.label}>Ends</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" className={ui.input} {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <p className={`text-xs ${ui.muted}`}>
            Optional schedule, in your local time. Leave both empty to run the sale until you remove it.
          </p>
          <FormField
            control={control}
            name="cost_per_item"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Cost per item</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className={ui.input}
                    {...numberInputProps(field)}
                  />
                </FormControl>
                <p className={`text-xs ${ui.muted}`}>Only you can see this</p>
                {margin !== null && <p className="text-sm font-medium text-[#141312]">Margin {margin}%</p>}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="tax_class"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Tax class</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TAX_CLASSES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {PRODUCT_FIELD_LABELS.tax_class[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className={`text-xs ${ui.muted}`}>Stored for your records.{pricesIncludeVat ? " Prices are shown including VAT." : ""}</p>
                <FormMessage />
              </FormItem>
            )}
          />
        </CardContent>
      </Card>

      {/* Inventory */}
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>Inventory</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField
            control={control}
            name="sku"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>SKU</FormLabel>
                <FormControl>
                  <Input className={ui.input} {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="barcode"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>GTIN / EAN / UPC</FormLabel>
                <FormControl>
                  <Input inputMode="numeric" className={ui.input} {...field} value={field.value ?? ""} />
                </FormControl>
                {barcodeError && <p className="text-sm font-medium text-destructive">{barcodeError}</p>}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="track_inventory"
            render={({ field }) => (
              <FormItem className="flex min-h-11 items-center justify-between gap-4 rounded-lg border p-3">
                <FormLabel className="text-base">Track stock</FormLabel>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="stock_quantity"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Stock</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    className={ui.input}
                    {...field}
                    disabled={stockLockedByVariants || trackInventory === false}
                  />
                </FormControl>
                {stockLockedByVariants && (
                  <p className={`text-xs ${ui.muted}`}>
                    Variants are active. Stock is managed per variant; this is a fallback figure.
                  </p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
          {trackInventory !== false && (
            <>
              <FormField
                control={control}
                name="inventory_policy"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={ui.label}>When out of stock</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {INVENTORY_POLICIES.map((p) => (
                          <SelectItem key={p} value={p}>
                            {PRODUCT_FIELD_LABELS.inventory_policy[p]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={control}
                name="low_stock_threshold"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={ui.label}>Low-stock alert at</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="1" placeholder="e.g. 5" className={ui.input} {...numberInputProps(field)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Organisation */}
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>Organisation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormField
            control={control}
            name="category_ids"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Categories</FormLabel>
                <FormControl>
                  <MultiSelect
                    className="[&_.flex-wrap>div]:max-w-full [&_.flex-wrap>div]:[overflow-wrap:anywhere] [&_[cmdk-item]]:[overflow-wrap:anywhere] [&_input]:min-w-0"
                    options={categories.map((cat) => ({ label: cat.name, value: cat.id }))}
                    selected={field.value || []}
                    onChange={(vals) => field.onChange(vals)}
                    placeholder="Select categories"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="tags"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Tags</FormLabel>
                <TagsInput value={field.value || []} onChange={field.onChange} />
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name="brand"
            render={({ field }) => (
              <FormItem>
                <FormLabel className={ui.label}>Brand</FormLabel>
                <FormControl>
                  <Input list="product-brand-options" autoComplete="off" className={ui.input} {...field} value={field.value ?? ""} />
                </FormControl>
                <datalist id="product-brand-options">
                  {brands.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
                <FormMessage />
              </FormItem>
            )}
          />
        </CardContent>
      </Card>
    </>
  );
}

const NONE = "__none";

/** Shipping card: profile, parcel, weight, customs. Hidden for digital products. */
export function ProductShippingCard({
  control,
  supabase,
  storeId,
}: {
  control: Control<any>;
  supabase: SupabaseClient;
  storeId: string;
}) {
  const productType = useWatch({ control, name: "product_type" }) as string | undefined;
  const [profiles, setProfiles] = useState<{ id: string; name: string; is_default: boolean }[]>([]);
  const [parcels, setParcels] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, pc] = await Promise.all([
        supabase.from("shipping_profiles").select("id, name, is_default").eq("store_id", storeId).order("created_at"),
        supabase.from("parcel_presets").select("id, name").eq("store_id", storeId).order("created_at"),
      ]);
      if (cancelled) return;
      setProfiles((p.data || []) as any);
      setParcels((pc.data || []) as any);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, storeId]);

  if (productType === "digital") return null;
  const defaultName = profiles.find((p) => p.is_default)?.name ?? "General";

  return (
    <Card className={ui.panel}>
      <CardHeader>
        <CardTitle className={ui.subheading}>Shipping</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField
          control={control}
          name="shipping_profile_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>Shipping profile</FormLabel>
              <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                <FormControl>
                  <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value={NONE}>{defaultName} (default)</SelectItem>
                  {profiles
                    .filter((p) => !p.is_default)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="parcel_preset_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>Parcel preset</FormLabel>
              <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
                <FormControl>
                  <SelectTrigger className="flex min-h-11 w-full items-center justify-between rounded-lg border-[#B8AEA7] bg-white px-3 text-left text-sm">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {parcels.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="weight"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>Weight (kg)</FormLabel>
              <FormControl>
                <Input type="number" min="0" step="0.001" placeholder="0.000" className={ui.input} {...numberInputProps(field)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="hs_code"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>HS code</FormLabel>
              <FormControl>
                <Input inputMode="numeric" className={ui.input} {...field} value={field.value ?? ""} />
              </FormControl>
              <p className={`text-xs ${ui.muted}`}>6 to 10 digits. Used for customs on international orders.</p>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="country_of_origin"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>Country of origin</FormLabel>
              <FormControl>
                <CountrySelect
                  value={String(field.value ?? "").toUpperCase()}
                  onChange={field.onChange}
                  ariaLabel="Country of origin"
                  allowNone
                  noneLabel="Not set"
                  className="min-h-11 rounded-lg border-[#B8AEA7] bg-white px-3 text-sm"
                />
              </FormControl>
              <p className={`text-xs ${ui.muted}`}>Where the product was made. Used for customs on international orders.</p>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}

/** Bottom card: URL handle, SEO title and description, with a Google-style preview. */
export function ProductSearchListingCard({
  control,
  storeOrigin,
  productId,
}: {
  control: Control<any>;
  storeOrigin: string;
  productId?: string;
}) {
  const name = (useWatch({ control, name: "name" }) as string) || "";
  const description = (useWatch({ control, name: "description" }) as string) || "";
  const handle = (useWatch({ control, name: "handle" }) as string) || "";
  const metaTitle = (useWatch({ control, name: "meta_title" }) as string) || "";
  const metaDescription = (useWatch({ control, name: "meta_description" }) as string) || "";

  const snippet = useMemo(
    () =>
      buildSeoSnippet({
        name: name || "Product name",
        metaTitle,
        metaDescription,
        // Descriptions are HTML now; the snippet shows text only.
        description: htmlToPlainText(description),
        storeOrigin,
        handle: handle.trim() || null,
        productId,
      }),
    [name, metaTitle, metaDescription, description, storeOrigin, handle, productId]
  );

  return (
    <Card className={ui.panel}>
      <CardHeader>
        <CardTitle className={ui.subheading}>Search engine listing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-[#E5E0DA] bg-white p-4">
          <p className="truncate text-xs text-[#4D5156]">{snippet.url}</p>
          <p className="mt-1 break-words text-lg leading-snug text-[#1A0DAB]">{snippet.title}</p>
          <p className="mt-1 break-words text-sm text-[#4D5156]">
            {snippet.description || "Add a description to see how this product may appear in search results."}
          </p>
        </div>

        <FormField
          control={control}
          name="handle"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>URL handle</FormLabel>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <span className="shrink-0 break-all text-sm text-[#4D5156]">{storeOrigin.replace(/\/+$/, "")}/product/</span>
                <FormControl>
                  <Input
                    className={`${ui.input} min-w-0 flex-1`}
                    placeholder="Generated from the name"
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
              </div>
              <p className={`text-xs ${ui.muted}`}>Optional. Leave blank to generate it from the product name.</p>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="meta_title"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>SEO title</FormLabel>
              <FormControl>
                <Input className={ui.input} {...field} value={field.value ?? ""} />
              </FormControl>
              <p className={`text-xs ${snippet.titleTooLong ? "text-amber-700" : ui.muted}`}>
                {(metaTitle.trim() || name.trim()).length} / {SEO_TITLE_MAX}
                {snippet.titleTooLong && " — search engines may cut this title short"}
              </p>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="meta_description"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={ui.label}>SEO description</FormLabel>
              <FormControl>
                <Textarea rows={3} className={`${ui.input} resize-y`} {...field} value={field.value ?? ""} />
              </FormControl>
              <p className={`text-xs ${snippet.descriptionTooLong ? "text-amber-700" : ui.muted}`}>
                {metaDescription.trim().length} / {SEO_DESCRIPTION_MAX}
                {snippet.descriptionTooLong && " — search engines may cut this description short"}
              </p>
              <FormMessage />
            </FormItem>
          )}
        />
      </CardContent>
    </Card>
  );
}
