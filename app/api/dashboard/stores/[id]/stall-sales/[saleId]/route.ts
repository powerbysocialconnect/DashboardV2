import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { stallHasFeature } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import { STALL_SALES_REQUIRES_PRO_ERROR } from "@/lib/stalls/discounts";

type Props = { params: Promise<{ id: string; saleId: string }> };

const SELECT_COLUMNS =
  "id, store_id, name, percent_off, scope, product_ids, category_ids, starts_at, ends_at, is_active, created_at, updated_at";

async function openStall(storeId: string, saleId: string, logAs?: { area: string; detail?: string }) {
  if (!isUuid(storeId) || !isUuid(saleId)) {
    return { error: NextResponse.json({ error: "Stall sale not found." }, { status: 404 }) } as const;
  }
  const access = await assertStoreOwnerOrAdmin(storeId, logAs);
  if ("error" in access) {
    return { error: NextResponse.json({ error: access.error }, { status: access.status }) } as const;
  }
  const { data: store } = await access.admin
    .from("stores")
    .select("id, owner_id, lane, branding, current_plan_name, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();
  const stall = stallScreensStore(store);
  if (!stall) {
    return { error: NextResponse.json({ error: "This is not a stall." }, { status: 404 }) } as const;
  }
  return { access, store: stall } as const;
}

/** PATCH /api/dashboard/stores/[id]/stall-sales/[saleId] (Pro only) */
export async function PATCH(request: NextRequest, props: Props) {
  const { id: storeId, saleId } = await props.params;
  const opened = await openStall(storeId, saleId, {
    area: "Stall sales",
    detail: "Updated a stall sale",
  });
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  if (!stallHasFeature(store.current_plan_name, "stallSales")) {
    return NextResponse.json(
      {
        error: STALL_SALES_REQUIRES_PRO_ERROR,
        code: "STALL_SALES_REQUIRES_PRO",
        requiresUpgrade: true,
        requiredPlan: "Stall Pro",
      },
      { status: 403 }
    );
  }

  const { data: existing } = await access.admin
    .from("stall_sales")
    .select(SELECT_COLUMNS)
    .eq("id", saleId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!existing) {
    return NextResponse.json({ error: "Stall sale not found." }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Enter stall sale details." }, { status: 400 });
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.name === "string" && body.name.trim()) {
    patch.name = body.name.trim().slice(0, 80);
  }
  if (body.percent_off !== undefined) {
    const pct = Number(body.percent_off);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
      return NextResponse.json(
        { error: "Enter a sale percentage between 1% and 90%." },
        { status: 400 }
      );
    }
    patch.percent_off = Math.round(pct * 100) / 100;
  }
  if (body.scope !== undefined) {
    if (body.scope !== "all" && body.scope !== "items" && body.scope !== "categories") {
      return NextResponse.json({ error: "Invalid sale scope." }, { status: 400 });
    }
    patch.scope = body.scope;
  }
  if (Array.isArray(body.product_ids)) {
    if (!body.product_ids.every((v) => typeof v === "string" && isUuid(v))) {
      return NextResponse.json({ error: "Invalid item IDs." }, { status: 400 });
    }
    patch.product_ids = [...new Set(body.product_ids)];
  }
  if (Array.isArray(body.category_ids)) {
    if (!body.category_ids.every((v) => typeof v === "string" && isUuid(v))) {
      return NextResponse.json({ error: "Invalid category IDs." }, { status: 400 });
    }
    patch.category_ids = [...new Set(body.category_ids)];
  }
  if (body.starts_at !== undefined) {
    const d = new Date(String(body.starts_at));
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ error: "Start date is not valid." }, { status: 400 });
    }
    patch.starts_at = d.toISOString();
  }
  if (body.ends_at !== undefined) {
    if (body.ends_at === null || body.ends_at === "") {
      patch.ends_at = null;
    } else {
      const d = new Date(String(body.ends_at));
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: "End date is not valid." }, { status: 400 });
      }
      patch.ends_at = d.toISOString();
    }
  }
  if (typeof body.is_active === "boolean") {
    patch.is_active = body.is_active;
  }

  const finalStarts = (patch.starts_at as string | undefined) ?? existing.starts_at;
  const finalEnds = patch.ends_at !== undefined ? (patch.ends_at as string | null) : existing.ends_at;
  if (finalStarts && finalEnds && new Date(finalEnds) <= new Date(finalStarts)) {
    return NextResponse.json({ error: "End date must be after the start date." }, { status: 400 });
  }

  const { data: sale, error } = await access.admin
    .from("stall_sales")
    .update(patch)
    .eq("id", saleId)
    .eq("store_id", storeId)
    .select(SELECT_COLUMNS)
    .single();

  if (error || !sale) {
    return NextResponse.json({ error: "Could not update this stall sale." }, { status: 400 });
  }

  return access.logSaved(NextResponse.json({ sale }));
}

/** DELETE /api/dashboard/stores/[id]/stall-sales/[saleId] */
export async function DELETE(_request: NextRequest, props: Props) {
  const { id: storeId, saleId } = await props.params;
  const opened = await openStall(storeId, saleId, {
    area: "Stall sales",
    detail: "Deleted a stall sale",
  });
  if ("error" in opened) return opened.error;
  const { access } = opened;

  const { data: deleted, error } = await access.admin
    .from("stall_sales")
    .delete()
    .eq("id", saleId)
    .eq("store_id", storeId)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not delete this stall sale." }, { status: 400 });
  }
  if (!deleted) {
    return NextResponse.json({ error: "Stall sale not found." }, { status: 404 });
  }

  return access.logSaved(NextResponse.json({ success: true }));
}
