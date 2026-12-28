"use client";

import { useEffect, useState, useMemo } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ArrowLeft, Plus, X, Loader2, Trash2, PlusCircle } from "lucide-react";
import { ImageUpload } from "@/components/dashboard/ImageUpload";
import { ProductContentSection, colourValues, useProductContent } from "@/components/custom-storefront/ProductContentSection";
import { MultiSelect } from "@/components/ui/multi-select";
import { toast } from "sonner";
import RichTextField from "@/components/dashboard/RichTextField";
import { MAX_PRODUCT_HTML_BYTES } from "@/lib/products/sanitizeProductHtml";
import { ProductTabsCard } from "@/components/dashboard/products/ProductTabsCard";
import {
  EMPTY_PRODUCT_TABS,
  productTabsError,
  saveProductTabs,
  type ProductTabsState,
} from "@/components/dashboard/products/productTabsData";
import { VariantsCard } from "@/components/dashboard/products/VariantsCard";
import { ModifiersCard, saveDraftModifiers } from "@/components/dashboard/products/ModifiersCard";
import type { ProductModifier } from "@/lib/commerce/modifiers";
import {
  EMPTY_VARIANTS,
  groupsForColours,
  saveVariants,
  variantSaveMessage,
  variantsError,
  type VariantsState,
} from "@/components/dashboard/products/variantsData";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2 } from "lucide-react";
import type { Category, Store } from "@/types/database";
import { isPlanLimitError, planLimitMessage } from "@/lib/billing/usageUi";
import { ProductQuotaBanner } from "@/components/dashboard/ProductQuotaBanner";
import type { StoreEntitlements } from "@/lib/billing/enforcement";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";
import { NoProductPlanNotice } from "@/components/dashboard/NoProductPlanNotice";
import {
  HANDLE_TAKEN_MESSAGE,
  PRODUCT_FIELDS_FORM_DEFAULTS,
  ProductFieldsCards,
  ProductSearchListingCard,
  ProductShippingCard,
  validateProductShipping,
  shippingFromRow,
  isHandleConflict,
  productFieldsFormShape,
  validateProductFields,
} from "@/components/dashboard/products/ProductFieldsCards";
import { useUpgradedStallFields } from "@/components/dashboard/products/useUpgradedStallFields";
import { toProductColumns } from "@/lib/products/productFields";
import { saveProductCost } from "@/lib/products/productCost";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { hasNoProductPlan, shouldRedirectSiteModeCommercePage } from "@/lib/themes/siteMode";

const productSchema = z.object({
  name: z.string().min(1, "Product name is required").max(200),
  // Sanitised HTML from RichTextField (older products: plain text). Same 100 KB cap as the storefront.
  description: z
    .string()
    .refine((v) => new TextEncoder().encode(v).length <= MAX_PRODUCT_HTML_BYTES, "The description is too long (100 KB max).")
    .optional()
    .or(z.literal("")),
  price: z.coerce.number().min(0, "Price must be positive"),
  compare_at_price: z.coerce
    .number()
    .min(0)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  stock_quantity: z.coerce.number().int().min(0, "Stock must be non-negative"),
  category_id: z.string().optional().or(z.literal("")),
  category_ids: z.array(z.string()).default([]),
  images: z.array(z.object({ url: z.string().url("Must be a valid URL") })),
  ...productFieldsFormShape,
});

type ProductFormValues = z.infer<typeof productSchema>;

function FormSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-9 w-48" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-24" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CreateProductPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [entitlements, setEntitlements] = useState<StoreEntitlements | null>(null);
  const router = useRouter();
  const supabase = createClient();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      description: "",
      price: 0,
      compare_at_price: undefined,
      stock_quantity: 0,
      category_id: "",
      category_ids: [],
      images: [],
      ...PRODUCT_FIELDS_FORM_DEFAULTS,
    } as any,
  });
  const [storeOrigin, setStoreOrigin] = useState("");

  const [variants, setVariants] = useState<VariantsState>(EMPTY_VARIANTS);
  const [modifierDrafts, setModifierDrafts] = useState<ProductModifier[]>([]);
  const [productTabs, setProductTabs] = useState<ProductTabsState>(EMPTY_PRODUCT_TABS);
  const [enabledTabKeys, setEnabledTabKeys] = useState<string[]>([]);

  const {
    fields: imageFields,
    append: appendImage,
    remove: removeImage,
  } = useFieldArray({ control: form.control, name: "images" });


  // Driptonia-only (custom-store plan): inert for every other store.
  const customContent = useProductContent(store, undefined);
  const stallExtras = useUpgradedStallFields(supabase, store);


  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: stores } = await supabase
        .from("stores")
        .select("*")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1);

      if (!stores || stores.length === 0) {
        router.push("/login");
        return;
      }

      const currentStore = stores[0] as Store;
      setStore(currentStore);
      try {
        setStoreOrigin(await getPrimaryStoreOrigin(supabase, currentStore));
      } catch {
        // preview falls back to a generic origin
      }

      const { data: cats } = await supabase
        .from("categories")
        .select("*")
        .or(`store_id.eq.${currentStore.id},store_id.is.null`)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (cats) setCategories(cats as Category[]);
      let entData: StoreEntitlements | null = null;
      try {
        const entRes = await fetch(`/api/dashboard/stores/${currentStore.id}/entitlements`);
        if (entRes.ok) {
          entData = await entRes.json();
        }
      } catch {
        // Non-blocking quota UI fetch
      }
      if (shouldRedirectSiteModeCommercePage(currentStore, entData)) {
        router.replace("/dashboard");
        return;
      }
      if (entData) {
        setEntitlements(entData);
      }
      setLoading(false);
    }

    init();
  }, [supabase, router]);

  const onSubmit = async (values: ProductFormValues) => {
    if (!store) return;
    if (entitlements?.isAtLimit) {
      toast.error(`Product limit reached (${entitlements.maxProducts}). Upgrade your plan to add more products.`);
      return;
    }
    const fields = validateProductFields(values, form.setError);
    const shippingColumns = validateProductShipping(values, form.setError);
    if (!fields || !shippingColumns) {
      toast.error("Please fix the highlighted fields.");
      return;
    }
    const variantProblem = variantsError(variants, Number(values.price)) || productTabsError(productTabs);
    if (variantProblem) {
      toast.error(variantProblem);
      return;
    }
    setSubmitting(true);

    try {
      // 1. Insert Product
      const { data: product, error } = await supabase
        .from("products")
        .insert({
          store_id: store.id,
          name: values.name,
          description: values.description || null,
          price: values.price,
          compare_at_price: values.compare_at_price || null,
          stock: values.stock_quantity,
          category_id: values.category_ids?.[0] || null,
          image_url: values.images?.[0]?.url || null,
          image_urls: values.images.map((img) => img.url),
          ...toProductColumns(fields),
          ...shippingColumns,
          ...stallExtras.columns(values.product_type),
          variants: null, // Clear legacy JSON variants
        })
        .select("id")
        .single();

      if (error) {
        if (isHandleConflict(error)) {
          form.setError("handle", { type: "validate", message: HANDLE_TAKEN_MESSAGE });
          toast.error(HANDLE_TAKEN_MESSAGE);
          setSubmitting(false);
          return;
        }
        if (isPlanLimitError(error)) {
          toast.error(planLimitMessage("products", { limit: entitlements?.maxProducts ?? undefined, plan: entitlements?.displayName }));
          setSubmitting(false);
          return;
        }
        throw error;
      }

      const costResult = await saveProductCost(supabase, product.id, fields.cost_per_item ?? null);
      if (costResult.error) {
        toast.error("Product saved, but the cost per item was not saved.");
      }

      // 2. Insert categories
      if (values.category_ids && values.category_ids.length > 0) {
        const categoryLinks = values.category_ids.map((catId) => ({
          product_id: product.id,
          category_id: catId,
        }));
        await supabase.from("product_categories").insert(categoryLinks);
      }

      // 3. Options and variants in one atomic save; then add-ons.
      let savedMessage = "Product created!";
      if (variants.rows.length > 0) {
        const variantSave = await saveVariants(supabase, product.id, variants);
        if (!variantSave.ok) {
          toast.error(`Product created, but the variants were not saved: ${variantSave.error}`);
          router.push(`/dashboard/products/${product.id}`);
          return;
        }
        savedMessage = variantSaveMessage(variantSave.result);
      }
      const modifierSave = await saveDraftModifiers(supabase, product.id, modifierDrafts);
      if (modifierSave.error) {
        toast.error("Product created, but the add-ons were not saved.");
        router.push(`/dashboard/products/${product.id}`);
        return;
      }
      const tabsSave = await saveProductTabs(supabase, product.id, productTabs, enabledTabKeys);
      if (tabsSave.error) {
        toast.error("Product created, but the product tabs were not saved.");
        router.push(`/dashboard/products/${product.id}`);
        return;
      }

      const contentSaved = await customContent.save(product.id);
      if (!contentSaved.ok) {
        toast.error(`Product created, but the page content was not saved: ${contentSaved.message}`);
        router.push(`/dashboard/products/${product.id}`);
        return;
      }
      toast.success(savedMessage);
      router.push("/dashboard/products");
    } catch (err: any) {
      console.error("Creation error:", err);
      toast.error(err.message || "Failed to create product");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <FormSkeleton />;

  if (hasNoProductPlan(entitlements)) {
    return (
      <div className="space-y-6">
        <header className="flex items-start gap-3">
          <Link href="/dashboard/products" data-own-back aria-label="Back to products" className={`${ui.button} mt-1 px-3`}>
            <Icon name="back" />
          </Link>
          <h1 className={`${ui.heading} mt-1`}>Add Product</h1>
        </header>
        <NoProductPlanNotice />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header: slim sticky bar on phones; subtitle sits below it and scrolls away */}
      <header className="sticky top-0 z-20 -mx-4 flex min-h-16 items-center gap-3 border-b border-[#E5E0DA] bg-[#FAFAFA]/95 px-4 py-2 shadow-[0_2px_8px_rgba(20,19,18,0.06)] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 xl:-mx-10 xl:px-10">
        <Link
          href="/dashboard/products"
          data-own-back aria-label="Back to products"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#E5E0DA] bg-white text-[#141312] hover:bg-[#F5F3F1]"
        >
          <Icon name="back" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight sm:text-[32px] sm:leading-tight sm:tracking-[-0.02em]">Add Product</h1>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => router.push("/dashboard/products")}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#E5E0DA] bg-white px-3 text-sm font-medium text-[#141312] hover:bg-[#F5F3F1] sm:px-4 sm:text-base"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="product-form"
            disabled={submitting || stallExtras.uploading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#141312] px-4 text-sm font-semibold text-white hover:bg-[#332E2A] disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-base"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span className="sm:hidden">{submitting ? "Saving…" : "Save"}</span>
            <span className="hidden sm:inline">{submitting ? "Creating…" : "Create Product"}</span>
          </button>
        </div>
      </header>
      <p className={`-mt-4 pl-0 text-sm ${ui.muted} sm:pl-14 sm:text-base`}>Create a new product for your store</p>

      <ProductQuotaBanner entitlements={entitlements} />

      <div className="flex items-center gap-2">
        {variants.rows.length > 0 ? (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#C5D9CC] bg-[#EDF5EF] px-4 text-sm font-medium text-[#28563B]">
            <CheckCircle2 className="h-4 w-4" />
            Variant Product
          </span>
        ) : (
          <span className="inline-flex min-h-11 items-center rounded-lg border border-[#E5E0DA] bg-white px-4 text-sm font-medium text-[#141312]">
            Simple Product
          </span>
        )}
      </div>

      <Form {...form}>
        <form
          id="product-form"
          onSubmit={form.handleSubmit(onSubmit, (errors) => {
            console.error("Form validation errors:", errors);
            toast.error("Please fill out all required fields correctly.");
          })}
          className="space-y-6"
        >
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
            {/* Left Column - Main Details */}
            <div className="min-w-0 space-y-6">
              {/* Basic Info */}
              <Card className={ui.panel}>
                <CardHeader>
                  <CardTitle className={ui.subheading}>Product Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={ui.label}>Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Product name" className={ui.input} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={ui.label}>Description</FormLabel>
                        <RichTextField
                          id="description"
                          storeId={store?.id}
                          value={field.value || ""}
                          onChange={field.onChange}
                          placeholder="Describe your product"
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              {/* Product Images */}
              <Card className={ui.panel}>
                <CardHeader>
                  <CardTitle className={ui.subheading}>Product Images</CardTitle>
                  <CardDescription className={ui.muted}>
                    These are the default images for your product.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="images"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <ImageUpload
                            value={(field.value || []).map((img: any) => img.url)}
                            disabled={submitting}
                            onChange={(urls) => field.onChange(urls.map(url => ({ url })))}
                            onRemove={(url) =>
                              field.onChange(
                                (field.value || []).filter((val: any) => val.url !== url)
                              )
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              {store && (
                <>
                  <VariantsCard
                    supabase={supabase}
                    storeId={store.id}
                    currency={store.currency || "GBP"}
                    basePrice={Number.isFinite(Number(form.watch("price"))) ? Number(form.watch("price")) : null}
                    images={(form.watch("images") || []).map((img: any) => img.url)}
                    value={variants}
                    onChange={setVariants}
                  />
                  <ModifiersCard
                    supabase={supabase}
                    currency={store.currency || "GBP"}
                    basePrice={Number.isFinite(Number(form.watch("price"))) ? Number(form.watch("price")) : null}
                    drafts={modifierDrafts}
                    onDraftsChange={setModifierDrafts}
                  />
                  <ProductTabsCard
                    supabase={supabase}
                    storeId={store.id}
                    value={productTabs}
                    onChange={setProductTabs}
                    onStoreTabs={setEnabledTabKeys}
                  />
                </>
              )}
              <ProductContentSection state={customContent} colours={colourValues(groupsForColours(variants.groups))} />
              <ProductSearchListingCard control={form.control as any} storeOrigin={storeOrigin || "https://your-store.pixeocommerce.com"} />
            </div>

            {/* Right Column - Pricing, Status */}
            <div className="min-w-0 space-y-6">
              <ProductFieldsCards
                control={form.control as any}
                supabase={supabase}
                storeId={store!.id}
                categories={categories}
                stockLockedByVariants={variants.rows.length > 0}
              />
              <ProductShippingCard control={form.control as any} supabase={supabase} storeId={store!.id} />
              {stallExtras.card(form.watch("product_type"))}

            </div>
          </div>
        </form>
      </Form>
    </div>
  );
}
