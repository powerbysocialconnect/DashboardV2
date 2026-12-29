import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import {
  itemLimitMessage,
  itemLimitsFor,
  stallHasFeature,
  validateStallItemForPlan,
  type StallItemRoom,
} from "@/lib/stalls/plans";
import { coOwnerItemRoom } from "@/lib/stalls/coOwnerItemRoom";
import { validateStallDigitalFilePath } from "@/lib/stalls/moneyRules";
import {
  DIGITAL_NOT_READY,
  CONDITION_NEEDED,
  parseStallItemInput,
  stallItemColumns,
  stallItemPlanFacts,
} from "@/lib/stalls/itemInput";
import { readStallVariants, STALL_VARIANT_SELECT } from "@/lib/stalls/variants";
import type { StallVariantInput } from "@/lib/stalls/itemInput";
import { stallVariantsChange } from "@/lib/stalls/variantForm";
import { handleFromName, isUuid } from "@/lib/products/handle";
import { hasReachedSetupItemCap, STALL_SETUP_ITEM_CAP_ERROR } from "@/lib/stalls/setupService";
import { stallScreensStore, stallSiteFor } from "@/lib/stalls/upgraded";
import {
  claimStallSetupItemSlot,
  releaseStallSetupItemSlot,
} from "@/lib/stalls/setupServiceServer";

type Props = { params: Promise<{ id: string }> };

const ITEM_COLUMNS =
  "id, name, handle, price, compare_at_price, sale_price, product_type, requires_shipping, demo_seed_key, category, category_id, description, care_notes, image_url, image_urls, stock, status, active, is_demo, condition, size_label, sizes, colors, item_type, one_of_one, accept_offers, pinned, postage_price, postage_service, free_postage, created_at, updated_at, updated_by, item_preset, item_facts, item_option_photos, " +
  STALL_VARIANT_SELECT;

const fail = (error: string, status: number, code?: string) =>
  NextResponse.json({ error, ...(code ? { code } : {}) }, { status });

async function openStall(
  storeId: string,
  access: Awaited<ReturnType<typeof assertStoreOwnerOrAdmin>>,
  /** Reading only: a store that was a stall lists its items for the stall sales it still has. */
  readOnly = false
) {
  if (!isUuid(storeId)) return { error: fail("Stall not found.", 404) } as const;
  if ("error" in access) return { error: fail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  const { data: store } = await access.admin
    .from("stores")
    .select("id, owner_id, name, subdomain, lane, branding, current_plan_name, unlimited_items, seller_type, business_contact, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();
  const stall = readOnly ? stallScreensStore(store) : stallSiteFor(store, access.memberRole);
  if (!stall) return { error: fail("This is not a stall.", 404) } as const;
  const room = access.memberRole === "co_owner" ? await coOwnerItemRoom(access.admin, storeId, store) : null;
  return { access, store: stall, room } as const;
}

/** The columns to save. Free postage on an item is a paid extra: other plans keep whatever was saved before. */
function itemColumns(item: Parameters<typeof stallItemColumns>[0], planName: string | null | undefined) {
  const columns: Record<string, unknown> = stallItemColumns(item);
  if (!stallHasFeature(planName, "freePostageRules")) delete columns.free_postage;
  return columns;
}

type Admin = Extract<Awaited<ReturnType<typeof openStall>>, { store: unknown }>["access"]["admin"];

import { claimSampleProduct, CLAIMED_SAMPLE_COLUMNS, shouldClearDemoFlag } from "@/lib/commerce/demoGuard";

async function countItems(admin: Admin, storeId: string) {
  const [all, pinned] = await Promise.all([
    admin.from("products").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("is_demo", false),
    admin.from("products").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("is_demo", false).eq("pinned", true),
  ]);
  if (all.error || pinned.error) return null;
  return { items: all.count ?? 0, pinned: pinned.count ?? 0 };
}

/** Makes sure the seller's category exists, so it becomes a tab. Prefers explicit categoryId when valid. */
async function saveCategory(
  admin: Admin,
  storeId: string,
  name: string | null,
  explicitCategoryId?: unknown
) {
  if (typeof explicitCategoryId === "string" && isUuid(explicitCategoryId)) {
    const { data: chosen } = await admin
      .from("categories")
      .select("id, name")
      .eq("id", explicitCategoryId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (chosen) return { ok: true as const, id: chosen.id as string, name: chosen.name as string };
  }
  if (!name) return { ok: true as const, id: null, name: null };
  const slug = handleFromName(name);
  const { data: found } = await admin
    .from("categories")
    .select("id, name")
    .eq("store_id", storeId)
    .eq("slug", slug)
    .maybeSingle();
  if (found) return { ok: true as const, id: found.id as string, name: found.name as string };
  const { data, error } = await admin
    .from("categories")
    .upsert({ store_id: storeId, name, slug, active: true }, { onConflict: "store_id,slug" })
    .select("id, name")
    .single();
  if (error || !data) {
    console.error("[stall-items] category save failed", error?.code);
    return { ok: false as const, id: null, name: null };
  }
  return { ok: true as const, id: data.id as string, name: data.name as string };
}

/** Options, variants and the item total in one database transaction (the same save function stores use). */
async function saveVariants(admin: Admin, itemId: string, input: StallVariantInput): Promise<boolean> {
  const { error } = await admin.rpc("save_stall_item_variants", {
    p_product_id: itemId,
    p_groups: input.groups,
    p_variants: input.variants,
  });
  if (error) console.error("[stall-items] variants save failed", error.code);
  return !error;
}

const VARIANTS_NOT_SAVED = "We could not save the options. Nothing was changed. Please try again.";

function saveError(
  error: { message?: string; code?: string } | null,
  planName: string | null | undefined,
  room: StallItemRoom | null
) {
  if (error?.message?.includes("QUOTA_EXCEEDED")) {
    return fail(itemLimitMessage(itemLimitsFor(planName, room), room), 403, "ITEM_LIMIT_REACHED");
  }
  console.error("[stall-items] save failed", error?.code);
  return fail("We could not save this item. Please try again.", 500);
}

/** GET: the stall's items, categories, counts and plan limits. */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId, await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true }), true);
  if ("error" in opened) return opened.error;
  const { access, store, room } = opened;
  const unlimited = store.unlimited_items === true || room?.maxItems === null;
  const limits = itemLimitsFor(store.current_plan_name, room);

  const [items, categories] = await Promise.all([
    access.admin
      .from("products")
      .select(ITEM_COLUMNS)
      .eq("store_id", storeId)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    access.admin
      .from("categories")
      .select("id, name, slug, parent_id, parent_name, sort_order")
      .eq("store_id", storeId)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);
  if (items.error || categories.error) return fail("We could not load your items. Please try again.", 500);

  const list = items.data ?? [];
  // Sample products do not count towards the item or pin limits.
  const own = (list as unknown as Array<{ pinned?: boolean | null; is_demo?: boolean | null }>).filter((it) => it.is_demo !== true);
  return NextResponse.json({
    store,
    limits,
    unlimitedItems: unlimited,
    itemCap: unlimited ? null : limits.maxItems,
    itemCount: own.length,
    pinnedCount: own.filter((it) => it.pinned === true).length,
    items: list,
    categories: categories.data ?? [],
  });
}

/** POST: add an item. Every plan limit is checked here, whatever the form allowed. */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Added a stall item" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access, store, room } = opened;

  const isNonOwnerAdmin = access.memberRole === "admin";
  if (isNonOwnerAdmin && hasReachedSetupItemCap(access.setupRequest)) {
    return fail(STALL_SETUP_ITEM_CAP_ERROR, 403, "SETUP_ITEM_CAP_REACHED");
  }

  const rawBody = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const rawDigitalPath =
    typeof rawBody?.digitalFilePath === "string"
      ? rawBody.digitalFilePath
      : typeof rawBody?.digital_file_path === "string"
      ? rawBody.digital_file_path
      : null;
  if (rawDigitalPath && rawDigitalPath.trim()) {
    const pathCheck = validateStallDigitalFilePath(storeId, rawDigitalPath);
    if (!pathCheck.ok) return fail(pathCheck.error, 400, "INVALID_DIGITAL_PATH");
  }

  const parsed = parseStallItemInput(rawBody);
  if (!parsed.ok) return fail(parsed.error, 400);
  const { item } = parsed;

  const counts = await countItems(access.admin, storeId);
  if (!counts) return fail("We could not check your plan. Please try again.", 500);
  const check = validateStallItemForPlan({
    planName: store.current_plan_name,
    unlimitedItems: store.unlimited_items === true,
    storeRoom: room,
    isNewItem: true,
    existingItemCount: counts.items,
    existingPinnedCount: counts.pinned,
    ...stallItemPlanFacts(item),
  });
  if (!check.ok) return fail(check.error ?? "Your plan does not include this.", 403, check.code);
  if (item.itemType === "digital" && !item.draft) return fail(DIGITAL_NOT_READY, 400, "DIGITAL_NOT_READY");

  const category = await saveCategory(access.admin, storeId, item.category, rawBody?.categoryId);
  if (!category.ok) return fail("We could not save the category. Please try again.", 500);

  const shouldTrackSetupCap = Boolean(
    isNonOwnerAdmin && access.setupRequest && !access.setupRequest.is_founder_override
  );
  if (shouldTrackSetupCap && access.setupRequest) {
    const claimed = await claimStallSetupItemSlot(access.admin, access.setupRequest.id);
    if (!claimed) {
      return fail(STALL_SETUP_ITEM_CAP_ERROR, 403, "SETUP_ITEM_CAP_REACHED");
    }
  }

  const { data, error } = await access.admin
    .from("products")
    .insert({
      store_id: storeId,
      handle: `${handleFromName(item.name)}-${crypto.randomUUID().slice(0, 6)}`,
      category_id: category.id,
      updated_by: access.user.id,
      is_demo: false,
      ...itemColumns(item, store.current_plan_name),
      category: category.name ?? item.category,
    })
    .select(ITEM_COLUMNS)
    .single();
  if (error || !data) {
    if (shouldTrackSetupCap && access.setupRequest) {
      await releaseStallSetupItemSlot(access.admin, access.setupRequest.id);
    }
    return saveError(error, store.current_plan_name, room);
  }
  const created = data as unknown as { id: string };
  if (item.variants?.variants.length) {
    if (!(await saveVariants(access.admin, created.id, item.variants))) {
      // An item without the options the seller typed would sell the wrong thing, so it does not stay.
      await access.admin.from("products").delete().eq("id", created.id).eq("store_id", storeId);
      if (shouldTrackSetupCap && access.setupRequest) {
        await releaseStallSetupItemSlot(access.admin, access.setupRequest.id);
      }
      return fail(VARIANTS_NOT_SAVED, 500);
    }
    const { data: full } = await access.admin.from("products").select(ITEM_COLUMNS).eq("id", created.id).single();
    return access.logSaved(NextResponse.json({ item: full ?? data }, { status: 201 }));
  }
  return access.logSaved(NextResponse.json({ item: data }, { status: 201 }));
}

const QUICK_ACTIONS = new Set(["publish", "unpublish", "pin", "unpin", "sold", "available"]);

/** PATCH: edit an item ({ itemId, ...fields }) or run one quick action ({ itemId, action }). */
export async function PATCH(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Changed a stall item" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access, store, room } = opened;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const itemId = typeof body?.itemId === "string" ? body.itemId : "";
  if (!isUuid(itemId)) return fail("Item not found.", 404);
  const { data: currentRow } = await access.admin
    .from("products")
    .select(ITEM_COLUMNS)
    .eq("id", itemId)
    .eq("store_id", storeId)
    .maybeSingle();
  const current = currentRow as unknown as { stock: number; pinned: boolean | null; item_type: string | null; condition: string | null; is_demo: boolean | null; demo_seed_key: string | null } | null;
  if (!current) return fail("Item not found.", 404);

  const counts = await countItems(access.admin, storeId);
  if (!counts) return fail("We could not check your plan. Please try again.", 500);

  const hasVariants = readStallVariants(current).variants.length > 0;
  let patch: Record<string, unknown>;
  let undoClaim: (() => Promise<void>) | null = null;
  if (typeof body?.action === "string") {
    const action = body.action;
    if (!QUICK_ACTIONS.has(action)) return fail("Unknown action.", 400);
    if (action === "publish" && current.item_type === "digital") return fail(DIGITAL_NOT_READY, 400, "DIGITAL_NOT_READY");
    if (action === "pin") {
      const check = validateStallItemForPlan({
        planName: store.current_plan_name,
        unlimitedItems: store.unlimited_items === true,
        storeRoom: room,
        isNewItem: false,
        existingItemCount: counts.items,
        existingPinnedCount: counts.pinned,
        wasPreviouslyPinned: current.pinned === true,
        photoCount: 0,
        itemType: "physical",
        hasSizeOrColourOptions: false,
        hasSalePrice: false,
        pinned: true,
      });
      if (!check.ok) return fail(check.error ?? "Your plan does not include pins.", 403, check.code);
    }
    if (hasVariants && action === "available" && Number(current.stock) <= 0) {
      return fail("Open Edit item and enter how many you have of each option.", 400, "VARIANT_STOCK_NEEDED");
    }
    if (hasVariants && action === "sold") {
      const { error: soldError } = await access.admin
        .from("product_variants")
        .update({ stock: 0, updated_at: new Date().toISOString() })
        .eq("product_id", itemId);
      if (soldError) return saveError(soldError, store.current_plan_name, room);
    }
    patch =
      action === "publish"
        ? { status: "active", visibility: "visible" }
        : action === "unpublish"
        ? { status: "draft", visibility: "hidden" }
        : action === "pin" || action === "unpin"
        ? { pinned: action === "pin" }
        : action === "sold"
        ? { stock: 0 }
        : { stock: Math.max(1, Number(current.stock) || 0) };
  } else {
    const rawDigitalPath =
      typeof body?.digitalFilePath === "string"
        ? body.digitalFilePath
        : typeof body?.digital_file_path === "string"
        ? body.digital_file_path
        : null;
    if (rawDigitalPath && rawDigitalPath.trim()) {
      const pathCheck = validateStallDigitalFilePath(storeId, rawDigitalPath);
      if (!pathCheck.ok) return fail(pathCheck.error, 400, "INVALID_DIGITAL_PATH");
    }
    const parsed = parseStallItemInput(body, current.condition ?? (current.is_demo ? "" : null));
    if (!parsed.ok) return fail(parsed.error, 400);
    const { item } = parsed;
    const check = validateStallItemForPlan({
      planName: store.current_plan_name,
      unlimitedItems: store.unlimited_items === true,
      storeRoom: room,
      isNewItem: false,
      existingItemCount: counts.items,
      existingPinnedCount: counts.pinned,
      wasPreviouslyPinned: current.pinned === true,
      ...stallItemPlanFacts(item),
    });
    if (!check.ok) return fail(check.error ?? "Your plan does not include this.", 403, check.code);
    if (item.itemType === "digital" && !item.draft) return fail(DIGITAL_NOT_READY, 400, "DIGITAL_NOT_READY");
    const category = await saveCategory(access.admin, storeId, item.category, body?.categoryId);
    if (!category.ok) return fail("We could not save the category. Please try again.", 500);
    patch = { ...itemColumns(item, store.current_plan_name), category: category.name ?? item.category, category_id: category.id };
    let sample: "untouched" | "claimed" | null = null;
    const { is_demo, demo_seed_key } = current;
    if (current.is_demo === true) {
      if (shouldClearDemoFlag(current, patch, item.variants ? [stallVariantsChange(current, item.variants)] : [])) {
        if (item.itemType === "physical" && !item.condition && !item.draft) return fail(CONDITION_NEEDED, 400);
        // Before the options are saved: a full plan must stop the whole edit, not half of it.
        const claim = await claimSampleProduct(access.admin, itemId);
        if (claim.error) {
          return saveError(claim.quota ? { message: "QUOTA_EXCEEDED" } : null, store.current_plan_name, room);
        }
        patch = { ...patch, ...CLAIMED_SAMPLE_COLUMNS };
        sample = "claimed";
        undoClaim = async () => {
          await access.admin.from("products").update({ is_demo, demo_seed_key }).eq("id", itemId).eq("store_id", storeId);
        };
      } else {
        // Nothing about the sample changed, so only where it shows is saved.
        patch = { status: patch.status, visibility: patch.visibility, pinned: patch.pinned };
        sample = "untouched";
      }
    }
    if (sample !== "untouched" && item.variants && (item.variants.variants.length > 0 || hasVariants)) {
      if (!(await saveVariants(access.admin, itemId, item.variants))) {
        await undoClaim?.();
        return fail(VARIANTS_NOT_SAVED, 500);
      }
    }
    // The database keeps the total of an item with variants.
    if (item.variants ? item.variants.variants.length > 0 : hasVariants) delete patch.stock;
  }

  const { data, error } = await access.admin
    .from("products")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .eq("store_id", storeId)
    .select(ITEM_COLUMNS)
    .single();
  if (error || !data) {
    await undoClaim?.();
    return saveError(error, store.current_plan_name, room);
  }
  return access.logSaved(NextResponse.json({ item: data }));
}

/** DELETE ?itemId=... */
export async function DELETE(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(
    storeId,
    await assertStoreOwnerOrAdmin(storeId, { area: "Products", detail: "Deleted a stall item" }, { allowCoOwner: true })
  );
  if ("error" in opened) return opened.error;
  const { access } = opened;
  const itemId = request.nextUrl.searchParams.get("itemId") ?? "";
  if (!isUuid(itemId)) return fail("Item not found.", 404);
  const { data, error } = await access.admin
    .from("products")
    .delete()
    .eq("id", itemId)
    .eq("store_id", storeId)
    .select("id");
  if (error) {
    // Orders keep a link to what was bought, so a sold item may not be removable.
    console.error("[stall-items] delete failed", error.code);
    return fail("This item cannot be deleted, most likely because it has an order. Unpublish it instead.", 409);
  }
  if (!data?.length) return fail("Item not found.", 404);
  return access.logSaved(NextResponse.json({ ok: true }));
}
