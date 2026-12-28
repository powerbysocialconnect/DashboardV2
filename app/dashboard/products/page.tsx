"use client";

import { useEffect, useState, useCallback } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Plus, Pencil, Trash2, Search, ChevronLeft, ChevronRight, Archive, Upload, ShoppingBag } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import { NoProductPlanNotice } from "@/components/dashboard/NoProductPlanNotice";
import { toast } from "sonner";
import type { Product, Category, Store } from "@/types/database";
import { hasVariants, resolvePrice, getTotalVariantStock } from "@/lib/commerce/productUtils";
import { ProductQuotaBanner } from "@/components/dashboard/ProductQuotaBanner";
import type { StoreEntitlements } from "@/lib/billing/enforcement";
import { hasNoProductPlan, shouldRedirectSiteModeCommercePage } from "@/lib/themes/siteMode";

const PAGE_SIZE = 10;

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
] as const;

/** One or two badges per row: the status, plus how the product is shown when it is not fully visible. */
function statusBadges(product: any): { label: string; variant: "default" | "secondary" | "outline" }[] {
  const status: string = product.status || (product.active === false ? "draft" : "active");
  const out: { label: string; variant: "default" | "secondary" | "outline" }[] = [];
  if (status === "draft") out.push({ label: "Draft", variant: "secondary" });
  else if (status === "archived") out.push({ label: "Archived", variant: "outline" });
  else out.push({ label: "Active", variant: "default" });
  if (product.is_demo === true) out.push({ label: "Sample", variant: "secondary" });
  if (product.visibility === "catalog_hidden") out.push({ label: "Link only", variant: "outline" });
  else if (product.visibility === "hidden") out.push({ label: "Hidden", variant: "outline" });
  return out;
}

function ProductsTableSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 w-[180px]" />
        <Skeleton className="h-10 w-[140px]" />
      </div>
      <div className="rounded-md border">
        <div className="p-4 space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-10 w-10 rounded" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [archiving, setArchiving] = useState(false);
  const [removingDemo, setRemovingDemo] = useState(false);
  const [demoCount, setDemoCount] = useState(0);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<StoreEntitlements | null>(null);
  const router = useRouter();
  const supabase = createClient();

  const loadProducts = useCallback(
    async (storeId: string, pageNum: number, searchTerm: string, catId: string, statusValue: string) => {
      const from = pageNum * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const select = catId && catId !== "all"
        ? "*, product_categories!inner(category_id, categories(name)), product_variants(price, stock)"
        : "*, product_categories(categories(name)), product_variants(price, stock)";

      let query = supabase
        .from("products")
        .select(select, { count: "exact" })
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range(from, to);

      if (statusValue && statusValue !== "all") {
        query = query.eq("status", statusValue);
      }
      if (searchTerm.trim()) {
        query = query.ilike("name", `%${searchTerm.trim()}%`);
      }
      if (catId && catId !== "all") {
        // Use the junction table to support multi-category products
        query = query.filter("product_categories.category_id", "eq", catId);
      }

      const [{ data, count }, { count: sampleCount }] = await Promise.all([
        query,
        supabase
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("store_id", storeId)
          .eq("is_demo", true),
      ]);
      setProducts((data || []) as Product[]);
      setTotalCount(count ?? 0);
      setDemoCount(sampleCount ?? 0);
    },
    [supabase]
  );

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

      const { data: cats } = await supabase
        .from("categories")
        .select("*")
        .or(`store_id.eq.${currentStore.id},store_id.is.null`)
        .order("name");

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
      await loadProducts(currentStore.id, 0, "", "all", "all");
      setLoading(false);
    }

    init();
  }, [supabase, router, loadProducts]);

  useEffect(() => {
    if (!store) return;
    const timeout = setTimeout(() => {
      setPage(0);
      loadProducts(store.id, 0, search, categoryFilter, statusFilter);
      setSelected([]);
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, categoryFilter, statusFilter, store, loadProducts]);

  useEffect(() => {
    if (!store) return;
    setSelected([]);
    loadProducts(store.id, page, search, categoryFilter, statusFilter);
  }, [page, store, search, categoryFilter, statusFilter, loadProducts]);

  const handleDelete = async (productId: string) => {
    if (!store) return;
    setDeleting(productId);

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("store_id", store.id);

    if (!error) {
      await loadProducts(store.id, page, search, categoryFilter, statusFilter);
    }
    setDeleting(null);
  };

  // Archiving keeps the product row (and its order history); it only hides it from the store.
  const archiveProducts = async (ids: string[], restore = false) => {
    if (!store || ids.length === 0) return;
    setArchiving(true);
    const { error } = await supabase
      .from("products")
      .update(restore ? { status: "draft", active: false } : { status: "archived", active: false })
      .in("id", ids)
      .eq("store_id", store.id);
    if (error) {
      toast.error(restore ? "Could not restore the selected products." : "Could not archive the selected products.");
    } else {
      toast.success(restore ? `${ids.length} restored as draft` : ids.length === 1 ? "Product archived" : `${ids.length} products archived`);
      setSelected([]);
      await loadProducts(store.id, page, search, categoryFilter, statusFilter);
    }
    setArchiving(false);
  };

  const toggleSelected = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  const getCategoryNames = (product: any) => {
    const pcs = product.product_categories || [];
    if (pcs.length > 0) {
      return pcs.map((pc: any) => pc.categories?.name).filter(Boolean).join(", ");
    }
    const cat = categories.find((c) => c.id === product.category_id);
    return cat?.name ?? "—";
  };

  const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: store?.currency || "USD",
    }).format(price);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-10 w-36" />
        </div>
        <ProductsTableSkeleton />
      </div>
    );
  }

  const handleRemoveDemoProducts = async () => {
    if (!store) return;
    setRemovingDemo(true);
    try {
      const res = await fetch(`/api/dashboard/stores/${store.id}/demo-products`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not remove sample products.");
        return;
      }
      toast.success(`Removed ${json.removedCount ?? 0} sample product${json.removedCount === 1 ? "" : "s"}.`);
      await loadProducts(store.id, 0, search, categoryFilter, statusFilter);
      setPage(0);
    } finally {
      setRemovingDemo(false);
    }
  };

  const noPlan = hasNoProductPlan(entitlements);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className={ui.heading}>Products</h1>
          <p className={`text-sm ${ui.muted}`}>
            Everything you sell. Add, edit or import products.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {demoCount > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="min-h-11" disabled={removingDemo}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove sample products
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove sample products?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This removes the {demoCount} untouched sample product{demoCount === 1 ? "" : "s"} added with your theme. Any product you edited or added yourself is never touched.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleRemoveDemoProducts}>
                    Remove sample products
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {!noPlan && (
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/import">
                <Upload className="mr-2 h-4 w-4" />
                Import products
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/products/attributes">Attributes</Link>
          </Button>
          {noPlan ? null : entitlements?.isAtLimit ? (
            <Button asChild variant="destructive" className="min-h-11">
              <Link href="/dashboard/billing">
                Upgrade to Add More
              </Link>
            </Button>
          ) : (
            <Button asChild className="min-h-11">
              <Link href="/dashboard/products/new">
                <Plus className="mr-2 h-4 w-4" />
                Add Product
              </Link>
            </Button>
          )}
        </div>
      </div>

      {noPlan ? <NoProductPlanNotice /> : <ProductQuotaBanner entitlements={entitlements} />}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="min-h-11 w-full sm:w-[180px]" aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTERS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Products Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {totalCount} product{totalCount !== 1 ? "s" : ""}
          </CardTitle>
          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <span className="text-sm text-muted-foreground">{selected.length} selected</span>
              {statusFilter === "archived" ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={archiving}
                  onClick={() => archiveProducts(selected, true)}
                >
                  {archiving ? "Restoring..." : "Restore as draft"}
                </Button>
              ) : (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="outline" className="min-h-11" disabled={archiving}>
                      <Archive className="mr-2 h-4 w-4" />
                      {archiving ? "Archiving..." : "Archive"}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="w-[calc(100%-2rem)] grid-cols-1">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Archive {selected.length} product{selected.length !== 1 ? "s" : ""}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Archived products disappear from your store but keep their order history. You can restore them from the Archived filter.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                      <AlertDialogAction className="min-h-11" onClick={() => archiveProducts(selected)}>
                        Archive
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-sm text-muted-foreground">
                {search || categoryFilter !== "all" || statusFilter !== "all"
                  ? statusFilter === "archived" && !search && categoryFilter === "all" ? "No archived products." : "No products match your filters."
                  : noPlan ? "No products yet." : "No products yet. Add your first product to get started."}
              </p>
              {!noPlan && !search && categoryFilter === "all" && statusFilter === "all" && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button asChild>
                    <Link href="/dashboard/products/new">
                      <Plus className="mr-2 h-4 w-4" />
                      Add Product
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/dashboard/import">
                      <Upload className="mr-2 h-4 w-4" />
                      Import products
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[44px] px-0">
                      <label className="flex h-11 w-11 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label="Select all products on this page"
                          className="h-4 w-4"
                          checked={products.length > 0 && products.every((p) => selected.includes(p.id))}
                          onChange={(e) => setSelected(e.target.checked ? products.map((p) => p.id) : [])}
                        />
                      </label>
                    </TableHead>
                    <TableHead className="hidden w-[60px] sm:table-cell">Image</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Price</TableHead>
                    <TableHead className="hidden sm:table-cell">Stock</TableHead>
                    <TableHead className="hidden md:table-cell">
                      Category
                    </TableHead>
                    <TableHead className="hidden sm:table-cell">Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="px-0">
                        <label className="flex h-11 w-11 cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            aria-label={`Select ${product.name}`}
                            className="h-4 w-4"
                            checked={selected.includes(product.id)}
                            onChange={() => toggleSelected(product.id)}
                          />
                        </label>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {product.image_urls?.[0] ? (
                          <div className="relative h-10 w-10 overflow-hidden rounded-md border">
                            <Image
                              src={product.image_urls[0]}
                              alt={product.name}
                              fill
                              className="object-cover"
                              sizes="40px"
                            />
                          </div>
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                            <ShoppingBag className="h-5 w-5 opacity-40" aria-hidden="true" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[12rem] break-words font-medium">
                        {product.name}
                        <div className="mt-1 text-sm font-normal text-muted-foreground sm:hidden">
                          {hasVariants(product)
                            ? `From ${formatPrice(resolvePrice(product, (product as any).product_variants?.find((v: any) => v.is_default) || (product as any).product_variants?.[0]))}`
                            : formatPrice(product.price)}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1 sm:hidden">
                          {statusBadges(product).map((b) => (
                            <Badge key={b.label} variant={b.variant} className="rounded">
                              {b.label}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {hasVariants(product) ? (
                          <span className="text-xs text-muted-foreground italic">
                            From {formatPrice(resolvePrice(product, (product as any).product_variants?.find((v: any) => v.is_default) || (product as any).product_variants?.[0]))}
                          </span>
                        ) : (
                          formatPrice(product.price)
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {hasVariants(product) ? (
                          <div className="flex flex-col">
                            <span className="font-medium">{getTotalVariantStock(product)}</span>
                            <span className="text-[10px] text-muted-foreground uppercase opacity-70">
                              {(product as any).product_variants?.length} Variants
                            </span>
                          </div>
                        ) : (
                          <span
                            className={
                              product.stock <= 0
                                ? "text-destructive font-medium"
                                : product.stock <= 5
                                ? "text-orange-600 font-medium"
                                : ""
                            }
                          >
                            {product.stock}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {getCategoryNames(product)}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {statusBadges(product).map((b) => (
                            <Badge key={b.label} variant={b.variant} className="rounded">
                              {b.label}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-11 w-11"
                            aria-label={`Edit ${product.name}`}
                            onClick={() =>
                              router.push(
                                `/dashboard/products/${product.id}`
                              )
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-11 w-11 text-destructive hover:text-destructive"
                                aria-label={`Delete ${product.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="w-[calc(100%-2rem)] grid-cols-1">
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Delete Product
                                </AlertDialogTitle>
                                <AlertDialogDescription className="break-words">
                                  Are you sure you want to delete &quot;
                                  {product.name}&quot;? This action cannot be
                                  undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDelete(product.id)}
                                  disabled={deleting === product.id}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  {deleting === product.id
                                    ? "Deleting..."
                                    : "Delete"}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    Page {page + 1} of {totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                    >
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages - 1, p + 1))
                      }
                      disabled={page >= totalPages - 1}
                    >
                      Next
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
