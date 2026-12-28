import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { stallSiteFor } from "@/lib/stalls/upgraded";
import { handleFromName, isUuid } from "@/lib/products/handle";
import { buildStallCategoryTree, MAX_STALL_CATEGORY_NAME, type StallCategoryRow } from "@/lib/stalls/categories";

type Props = { params: Promise<{ id: string }> };

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const CAT_COLUMNS = "id, name, slug, parent_id, parent_name, sort_order, active";

async function openStall(storeId: string, access: Awaited<ReturnType<typeof assertStoreOwnerOrAdmin>>) {
  if (!isUuid(storeId)) return { error: fail("Stall not found.", 404) } as const;
  if ("error" in access) return { error: fail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  const { data: store } = await access.admin
    .from("stores")
    .select("id, lane, branding, current_plan_name, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();
  if (!stallSiteFor(store, access.memberRole)) return { error: fail("This is not a stall.", 404) } as const;
  return { access, store } as const;
}

type Admin = Extract<Awaited<ReturnType<typeof openStall>>, { store: unknown }>["access"]["admin"];

async function loadTree(admin: Admin, storeId: string) {
  const { data, error } = await admin
    .from("categories")
    .select(CAT_COLUMNS)
    .eq("store_id", storeId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) return null;
  const rows = (data ?? []) as StallCategoryRow[];
  return { categories: rows, tree: buildStallCategoryTree(rows) };
}

async function uniqueSlug(admin: Admin, storeId: string, base: string, excludeId?: string) {
  const raw = handleFromName(base) || "category";
  const { data } = await admin.from("categories").select("id, slug").eq("store_id", storeId);
  const used = new Set(
    ((data ?? []) as Array<{ id: string; slug: string }>)
      .filter((r) => !excludeId || r.id !== excludeId)
      .map((r) => r.slug)
  );
  if (!used.has(raw)) return raw;
  let n = 2;
  while (used.has(`${raw}-${n}`)) n += 1;
  return `${raw}-${n}`;
}

/** GET: list this stall's categories (flat + 2-level tree). */
export async function GET(_req: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId, await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true }));
  if ("error" in opened) return opened.error;
  const loaded = await loadTree(opened.access.admin, storeId);
  if (!loaded) return fail("We could not load your categories.", 500);
  return NextResponse.json(loaded);
}

/** POST: add a main category or subcategory ({ name, parentId? }). */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Added a stall category" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access } = opened;
  const { admin } = access;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_STALL_CATEGORY_NAME) : "";
  if (name.length < 1) return fail("Enter a category name.", 400);

  const parentId = typeof body?.parentId === "string" && body.parentId.trim() ? body.parentId.trim() : null;
  if (parentId) {
    if (!isUuid(parentId)) return fail("Parent category not found.", 404);
    const { data: parent } = await admin
      .from("categories")
      .select("id, parent_id")
      .eq("id", parentId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (!parent) return fail("Parent category not found.", 404);
    if (parent.parent_id) return fail("Subcategories can only sit under a main category.", 400);
  }

  let siblingsQuery = admin.from("categories").select("name, sort_order").eq("store_id", storeId);
  siblingsQuery = parentId ? siblingsQuery.eq("parent_id", parentId) : siblingsQuery.is("parent_id", null);
  const { data: siblings } = await siblingsQuery;
  const siblingRows = (siblings ?? []) as Array<{ name?: string | null; sort_order?: number | null }>;
  const needle = name.toLowerCase();
  if (siblingRows.some((r) => (r.name ?? "").trim().toLowerCase() === needle)) {
    return fail(
      parentId
        ? "That subcategory already exists under this category in this stall."
        : "That category already exists in this stall.",
      409
    );
  }
  const maxOrder = siblingRows.reduce(
    (max, r) => Math.max(max, typeof r.sort_order === "number" ? r.sort_order : 0),
    0
  );

  const slug = await uniqueSlug(admin, storeId, name);
  const { data: created, error } = await admin
    .from("categories")
    .insert({
      store_id: storeId,
      name,
      slug,
      parent_id: parentId,
      sort_order: maxOrder + 1,
      active: true,
    })
    .select(CAT_COLUMNS)
    .single();
  if (error || !created) return fail("We could not save this category. Please try again.", 500);

  const loaded = await loadTree(admin, storeId);
  return access.logSaved(
    NextResponse.json({ category: created, ...(loaded ?? {}) }, { status: 201 })
  );
}

/** PATCH: rename a category ({ id, name }) or reorder siblings ({ order: string[] }). */
export async function PATCH(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Updated a stall category" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access } = opened;
  const { admin } = access;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  if (Array.isArray(body?.order)) {
    const order = (body.order as unknown[]).filter((v): v is string => typeof v === "string" && isUuid(v));
    if (order.length === 0) return fail("Nothing to reorder.", 400);
    for (let i = 0; i < order.length; i++) {
      await admin
        .from("categories")
        .update({ sort_order: i + 1 })
        .eq("id", order[i])
        .eq("store_id", storeId);
    }
    const loaded = await loadTree(admin, storeId);
    return access.logSaved(NextResponse.json(loaded ?? { ok: true }));
  }

  const catId = typeof body?.id === "string" ? body.id : "";
  if (!isUuid(catId)) return fail("Category not found.", 404);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_STALL_CATEGORY_NAME) : "";
  if (name.length < 1) return fail("Enter a category name.", 400);

  const { data: current } = await admin
    .from("categories")
    .select("id, parent_id")
    .eq("id", catId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!current) return fail("Category not found.", 404);

  let siblingsQuery = admin.from("categories").select("id, name").eq("store_id", storeId);
  siblingsQuery = current.parent_id
    ? siblingsQuery.eq("parent_id", current.parent_id)
    : siblingsQuery.is("parent_id", null);
  const { data: siblings } = await siblingsQuery;
  const needle = name.toLowerCase();
  if (
    ((siblings ?? []) as Array<{ id: string; name?: string | null }>).some(
      (r) => r.id !== catId && (r.name ?? "").trim().toLowerCase() === needle
    )
  ) {
    return fail(
      current.parent_id
        ? "That subcategory already exists under this category in this stall."
        : "That category already exists in this stall.",
      409
    );
  }

  const slug = await uniqueSlug(admin, storeId, name, catId);
  const { error } = await admin
    .from("categories")
    .update({ name, slug })
    .eq("id", catId)
    .eq("store_id", storeId);
  if (error) return fail("We could not rename this category.", 500);

  // Keep denormalized product.category text and child parent_name in sync for this category.
  await Promise.all([
    admin.from("products").update({ category: name }).eq("store_id", storeId).eq("category_id", catId),
    admin.from("categories").update({ parent_name: name }).eq("store_id", storeId).eq("parent_id", catId),
  ]);

  const loaded = await loadTree(admin, storeId);
  return access.logSaved(NextResponse.json(loaded ?? { ok: true }));
}

/** DELETE: remove a category (and its subcategories, if any) and unlink items. */
export async function DELETE(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Removed a stall category" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access } = opened;
  const { admin } = access;

  const urlId = request.nextUrl.searchParams.get("categoryId") ?? "";
  const body = urlId ? null : ((await request.json().catch(() => null)) as Record<string, unknown> | null);
  const catId = urlId || (typeof body?.id === "string" ? body.id : "");
  if (!isUuid(catId)) return fail("Category not found.", 404);

  const { data: current } = await admin
    .from("categories")
    .select("id")
    .eq("id", catId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!current) return fail("Category not found.", 404);

  const { data: children } = await admin
    .from("categories")
    .select("id")
    .eq("store_id", storeId)
    .eq("parent_id", catId);
  const allIds = [catId, ...((children ?? []) as Array<{ id: string }>).map((c) => c.id)];

  await admin
    .from("products")
    .update({ category_id: null, category: null })
    .eq("store_id", storeId)
    .in("category_id", allIds);

  const { error } = await admin.from("categories").delete().eq("store_id", storeId).in("id", allIds);
  if (error) return fail("We could not delete this category.", 500);

  const loaded = await loadTree(admin, storeId);
  return access.logSaved(NextResponse.json({ ok: true, deleted: allIds.length, ...(loaded ?? {}) }));
}
