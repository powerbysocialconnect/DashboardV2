"use client";

import { useEffect, useState, useMemo } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, Loader2, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { Icon } from "@/components/dashboard/dashboard-shell";
import { ImageUpload } from "@/components/dashboard/ImageUpload";
import { ProductContentSection, colourValues, useProductContent } from "@/components/custom-storefront/ProductContentSection";
import {
  HANDLE_TAKEN_MESSAGE,
  PRODUCT_FIELDS_FORM_DEFAULTS,
  ProductFieldsCards,
  ProductSearchListingCard,
  ProductShippingCard,
  validateProductShipping,
  isHandleConflict,
  productFieldsFormShape,
  validateProductFields,
} from "@/components/dashboard/products/ProductFieldsCards";
import { useUpgradedStallFields } from "@/components/dashboard/products/useUpgradedStallFields";
import { fromProductRow, toProductColumns } from "@/lib/products/productFields";
import { loadProductCost, saveProductCost } from "@/lib/products/productCost";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import {
  CLAIMED_SAMPLE_COLUMNS,
  isQuotaError,
  SAMPLE_CLAIM_QUOTA_MESSAGE,
} from "@/lib/commerce/demoGuard";
import {
  NOTHING_RELATED,
  productColumnsFromForm,
  productFormFromRow,
  productImageUrl,
  productWasChanged,
  relatedToProduct,
  type ProductRelated,
} from "@/components/dashboard/products/productRelated";
import { toast } from "sonner";
import RichTextField from "@/components/dashboard/RichTextField";
import { MAX_PRODUCT_HTML_BYTES } from "@/lib/products/sanitizeProductHtml";
import { ProductTabsCard } from "@/components/dashboard/products/ProductTabsCard";
import {
  EMPTY_PRODUCT_TABS,
  loadProductTabs,
  productTabsError,
  saveProductTabs,
  type ProductTabsState,
} from "@/components/dashboard/products/productTabsData";
import { VariantsCard } from "@/components/dashboard/products/VariantsCard";
import { ModifiersCard } from "@/components/dashboard/products/ModifiersCard";
import {
  EMPTY_VARIANTS,
  groupsForColours,
  loadVariantsState,
  saveVariants,
  variantSaveMessage,
  variantsError,
  type VariantsState,
} from "@/components/dashboard/products/variantsData";
import { Badge } from "@/components/ui/badge";
import type { Product, Category, Store } from "@/types/database";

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
  images: z.array(z.object({ url: productImageUrl })),
  ...productFieldsFormShape,
});

type ProductFormValues = z.infer<typeof productSchema>;

function EditProductSkeleton() {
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
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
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

export default function EditProductPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;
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
  // If variants could not be loaded, never save (an empty grid would remove them).
  const [variantsLoadFailed, setVariantsLoadFailed] = useState(false);
  // Simple products that stay simple skip the variants save entirely.
  const [hadVariants, setHadVariants] = useState(false);
  const [productTabs, setProductTabs] = useState<ProductTabsState>(EMPTY_PRODUCT_TABS);
  const [enabledTabKeys, setEnabledTabKeys] = useState<string[]>([]);
  const [tabsLoadFailed, setTabsLoadFailed] = useState(false);
  // What was loaded next to the product row, to see whether a sample was really changed.
  const [savedRelated, setSavedRelated] = useState<Omit<ProductRelated, "enabledTabKeys" | "content">>(NOTHING_RELATED);

  const {
    fields: imageFields,
    append: appendImage,
    remove: removeImage,
  } = useFieldArray({ control: form.control, name: "images" });


  // Driptonia-only (custom-store plan): inert for every other store.
  const customContent = useProductContent(store, productId);
  const stallExtras = useUpgradedStallFields(supabase, store, product as any);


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
      getPrimaryStoreOrigin(supabase, currentStore).then(setStoreOrigin).catch(() => {});

      const [productResult, catsResult] = await Promise.all([
        supabase
          .from("products")
          .select(`
            *,
            product_categories(category_id)
          `)
          .eq("id", productId)
          .eq("store_id", currentStore.id)
          .single(),
        supabase
          .from("categories")
          .select("*")
          .or(`store_id.eq.${currentStore.id},store_id.is.null`)
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
      ]);

      if (catsResult.data) setCategories(catsResult.data as Category[]);

      if (productResult.error || !productResult.data) {
        setError("Product not found or you don't have permission to edit it.");
        setLoading(false);
        return;
      }

      const prod = productResult.data as any;
      setProduct(prod);

      const linkedCategoryIds: string[] = (prod.product_categories || []).map(
        (pc: any) => pc.category_id
      );
      const loaded = { ...NOTHING_RELATED };
      try {
        const loadedVariants = await loadVariantsState(supabase, prod.id);
        setVariants(loadedVariants);
        loaded.variants = loadedVariants;
        setHadVariants(loadedVariants.groups.length > 0 || loadedVariants.rows.length > 0);
      } catch {
        setVariantsLoadFailed(true);
        toast.error("Could not load this product's variants");
      }
      try {
        loaded.tabs = await loadProductTabs(supabase, prod.id);
        setProductTabs(loaded.tabs);
      } catch {
        setTabsLoadFailed(true);
        toast.error("Could not load this product's tabs");
      }

      const cost = await loadProductCost(supabase, prod.id);
      loaded.cost = cost ?? null;
      loaded.categoryIds = linkedCategoryIds.length > 0 ? linkedCategoryIds : prod.category_id ? [prod.category_id] : [];
      setSavedRelated(loaded);
      form.reset(productFormFromRow(prod, cost, loaded.categoryIds) as any);

      setLoading(false);
    }

    init();
  }, [supabase, router, productId, form]);

  const onSubmit = async (values: ProductFormValues) => {
    if (!store || !product) return;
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
      // 1. Update Product Basic Info
      const columns = productColumnsFromForm(values, fields, shippingColumns);
      const nextRelated = relatedToProduct({
        variants,
        tabs: productTabs,
        enabledTabKeys,
        cost: fields.cost_per_item ?? null,
        categoryIds: values.category_ids ?? [],
        content: customContent.value,
      });
      const clearDemo =
        (product as any).is_demo === true &&
        productWasChanged(
          product,
          columns,
          // The page content loads by itself. Until then there is nothing to compare.
          relatedToProduct({ ...savedRelated, enabledTabKeys, content: customContent.saved }),
          nextRelated
        );
      const { error: updateError } = await supabase
        .from("products")
        .update({
          ...columns,
          ...stallExtras.columns(values.product_type),
          ...(clearDemo ? CLAIMED_SAMPLE_COLUMNS : {}),
          variants: null, // Clear legacy JSON variants
        })
        .eq("id", product.id)
        .eq("store_id", store.id);

      if (updateError) {
        if (isHandleConflict(updateError)) {
          form.setError("handle", { type: "validate", message: HANDLE_TAKEN_MESSAGE });
          toast.error(HANDLE_TAKEN_MESSAGE);
          setSubmitting(false);
          return;
        }
        if (clearDemo && isQuotaError(updateError)) {
          setError(SAMPLE_CLAIM_QUOTA_MESSAGE);
          toast.error(SAMPLE_CLAIM_QUOTA_MESSAGE);
          return;
        }
        throw updateError;
      }

      const costResult = await saveProductCost(supabase, product.id, fields.cost_per_item ?? null);
      if (costResult.error) {
        toast.error("Product saved, but the cost per item was not saved.");
      }

      // 2. Update Product Categories
      await supabase.from("product_categories").delete().eq("product_id", product.id);
      if (values.category_ids?.length > 0) {
        await supabase.from("product_categories").insert(
          values.category_ids.map(catId => ({ product_id: product.id, category_id: catId }))
        );
      }

      // 3. Options and variants: one atomic save that keeps variant ids (cart links, order history).
      const nothingToSave = !hadVariants && variants.rows.length === 0 && variants.groups.length === 0;
      const variantSave = variantsLoadFailed || nothingToSave
        ? ({ ok: true, result: null } as const)
        : await saveVariants(supabase, product.id, variants);
      if (!variantSave.ok) {
        setError(`Product saved, but the variants were not: ${variantSave.error}`);
        toast.error("Product saved, but the variants were not.");
        return;
      }

      if (!tabsLoadFailed) {
        const tabsSave = await saveProductTabs(supabase, product.id, productTabs, enabledTabKeys);
        if (tabsSave.error) {
          setError(`Product saved, but the product tabs were not: ${tabsSave.error}`);
          toast.error("Product saved, but the product tabs were not.");
          return;
        }
      }

      const contentSaved = await customContent.save(productId);
      if (!contentSaved.ok) {
        toast.error(`Product saved, but the page content was not: ${contentSaved.message}`);
        return;
      }
      toast.success(variants.rows.length || variantSave.result?.deleted || variantSave.result?.deactivated ? variantSaveMessage(variantSave.result) : "Product updated");
      router.push("/dashboard/products");
    } catch (err: any) {
      console.error("Save error:", err);
      setError(err.message || "Failed to update product. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!store || !product) return;
    setDeleting(true);

    const { error: deleteError } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .eq("store_id", store.id);

    if (deleteError) {
      setError("Failed to delete product. Please try again.");
      setDeleting(false);
      return;
    }

    router.push("/dashboard/products");
  };

  if (loading) return <EditProductSkeleton />;

  if (error && !product) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-destructive mb-4">{error}</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/products" data-own-back>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Products
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header: slim sticky bar on phones; product name and Delete sit below it */}
      <header className="sticky top-0 z-20 -mx-4 flex min-h-16 items-center gap-3 border-b border-[#E5E0DA] bg-[#FAFAFA]/95 px-4 py-2 shadow-[0_2px_8px_rgba(20,19,18,0.06)] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 xl:-mx-10 xl:px-10">
        <Link
          href="/dashboard/products"
          data-own-back aria-label="Back to products"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#E5E0DA] bg-white text-[#141312] hover:bg-[#F5F3F1]"
        >
          <Icon name="back" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight sm:text-3xl">Edit Product</h1>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Button type="button" variant="outline" className="h-11 px-3 sm:px-4" onClick={() => router.push("/dashboard/products")}>
            Cancel
          </Button>
          <Button type="submit" form="product-edit-form" disabled={submitting || stallExtras.uploading} className="h-11 px-4 sm:px-5">
            {submitting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            <span className="sm:hidden">Save</span>
            <span className="hidden sm:inline">Save Changes</span>
          </Button>
        </div>
      </header>
      <div className="-mt-4 flex flex-wrap items-center justify-between gap-3 pl-0 sm:pl-14">
        <p className="min-w-0 break-words text-sm text-muted-foreground">{product?.name}</p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="w-[calc(100%-2rem)] grid-cols-1">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Product</AlertDialogTitle>
              <AlertDialogDescription className="break-words">
                Are you sure you want to delete &quot;{product?.name}&quot;?
                This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        {variants.rows.length > 0 ? (
          <Badge className="bg-blue-50 text-blue-600 border-blue-100 hover:bg-blue-50">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Variant Product
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground font-normal">
            Simple Product
          </Badge>
        )}
      </div>

      <div className="hidden">
        {/* Placeholder for future use */}
      </div>

      <Form {...form}>
        <form id="product-edit-form" onSubmit={form.handleSubmit(onSubmit, (errors) => {
          console.error("Form validation errors:", errors);
        })} className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left Column - Main Details */}
            <div className="min-w-0 space-y-6 lg:col-span-2">
              {/* Basic Info */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Product Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Product name" {...field} />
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
                        <FormLabel>Description</FormLabel>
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
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Product Images</CardTitle>
                  <CardDescription>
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

              <VariantsCard
                supabase={supabase}
                storeId={store!.id}
                currency={store?.currency || "GBP"}
                basePrice={Number.isFinite(Number(form.watch("price"))) ? Number(form.watch("price")) : null}
                images={(form.watch("images") || []).map((img: any) => img.url)}
                value={variants}
                onChange={setVariants}
              />
              <ModifiersCard
                supabase={supabase}
                productId={product!.id}
                currency={store?.currency || "GBP"}
                basePrice={Number.isFinite(Number(form.watch("price"))) ? Number(form.watch("price")) : null}
              />
              <ProductTabsCard
                supabase={supabase}
                storeId={store!.id}
                value={productTabs}
                onChange={setProductTabs}
                onStoreTabs={setEnabledTabKeys}
                product={product as unknown as Record<string, unknown>}
              />
              <ProductContentSection state={customContent} colours={colourValues(groupsForColours(variants.groups))} />
              <ProductSearchListingCard
                control={form.control as any}
                storeOrigin={storeOrigin || "https://your-store.pixeocommerce.com"}
                productId={product?.id}
              />
            </div>

            {/* Right Column - Pricing, Status */}
            <div className="space-y-6">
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
