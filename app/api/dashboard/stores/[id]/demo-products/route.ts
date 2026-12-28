import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";

/**
 * DELETE /api/dashboard/stores/[id]/demo-products
 * Removes ONLY untouched seeded demo products (`is_demo = true`) for this store.
 * Never deletes any product the owner edited or added (`is_demo = false`).
 * Also cleans up untouched demo categories that no longer hold any owner product.
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await context.params;
  const access = await assertStoreOwnerOrAdmin(
    storeId,
    { area: "Products", detail: "Removed sample products" },
    { allowCoOwner: true }
  );
  if ("error" in access) {
    return NextResponse.json(
      { error: access.error ?? "Not allowed." },
      { status: access.status ?? 403 }
    );
  }

  const { admin } = access;

  // 1. Delete ONLY untouched demo products for this store (strictly scoped by store_id + is_demo = true)
  const { data: deletedProducts, error: delErr } = await admin
    .from("products")
    .delete()
    .eq("store_id", storeId)
    .eq("is_demo", true)
    .select("id");

  if (delErr) {
    console.error("[demo-products] delete failed:", delErr);
    return NextResponse.json(
      { error: "Could not remove the samples. Please try again." },
      { status: 500 }
    );
  }

  // 2. Clean up untouched demo categories that have no remaining products (via category_id OR product_categories)
  const { data: remainingOwnerProducts } = await admin
    .from("products")
    .select("id, category_id")
    .eq("store_id", storeId);

  const usedCategoryIds = new Set<string>(
    (remainingOwnerProducts ?? [])
      .map((p: { id: string; category_id: string | null }) => p.category_id)
      .filter((cid: string | null): cid is string => Boolean(cid))
  );

  const remainingProdIds = (remainingOwnerProducts ?? []).map((p: { id: string }) => p.id);
  if (remainingProdIds.length > 0) {
    const { data: linkedCats } = await admin
      .from("product_categories")
      .select("category_id")
      .in("product_id", remainingProdIds);
    for (const row of (linkedCats ?? []) as Array<{ category_id: string | null }>) {
      if (row.category_id) usedCategoryIds.add(row.category_id);
    }
  }

  const { data: demoCats } = await admin
    .from("categories")
    .select("id, parent_id")
    .eq("store_id", storeId)
    .eq("is_demo", true);

  // A sub-category that is still in use keeps its main category too.
  for (const c of (demoCats ?? []) as Array<{ id: string; parent_id: string | null }>) {
    if (c.parent_id && usedCategoryIds.has(c.id)) usedCategoryIds.add(c.parent_id);
  }

  const removableCatIds = (demoCats ?? [])
    .map((c: { id: string }) => c.id)
    .filter((cid: string) => !usedCategoryIds.has(cid));

  if (removableCatIds.length > 0) {
    await admin
      .from("categories")
      .delete()
      .eq("store_id", storeId)
      .eq("is_demo", true)
      .in("id", removableCatIds);
  }

  const { data: storeRow } = await admin
    .from("stores")
    .select("subdomain")
    .eq("id", storeId)
    .maybeSingle();

  if (storeRow?.subdomain) {
    revalidatePath(`/store/${storeRow.subdomain}`, "layout");
  }

  return access.logSaved(
    NextResponse.json({
      ok: true,
      removedCount: (deletedProducts ?? []).length,
    })
  );
}
