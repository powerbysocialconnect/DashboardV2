import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { stallHasFeature } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import { STALL_SALES_REQUIRES_PRO_ERROR } from "@/lib/stalls/discounts";

type Props = { params: Promise<{ id: string }> };

const SELECT_COLUMNS =
  "id, store_id, name, percent_off, scope, product_ids, category_ids, starts_at, ends_at, is_active, created_at, updated_at";

async function openStall(storeId: string, logAs?: { area: string; detail?: string }) {
  if (!isUuid(storeId)) {
    return { error: NextResponse.json({ error: "Stall not found." }, { status: 404 }) } as const;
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

function parseUuidArray(raw: unknown): string[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  const ids = raw.filter((v): v is string => typeof v === "string" && isUuid(v));
  return ids.length === raw.length ? [...new Set(ids)] : null;
}

/** GET /api/dashboard/stores/[id]/stall-sales */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId);
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  const { data: sales, error } = await access.admin
    .from("stall_sales")
    .select(SELECT_COLUMNS)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load stall sales." }, { status: 500 });
  }

  return NextResponse.json({
    allowed: stallHasFeature(store.current_plan_name, "stallSales"),
    sales: sales ?? [],
  });
}

/** POST /api/dashboard/stores/[id]/stall-sales (Pro only) */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId, {
    area: "Stall sales",
    detail: "Created a stall sale",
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

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Enter stall sale details." }, { status: 400 });
  }

  const name =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim().slice(0, 80)
      : "Stall sale";
  const pct = Number(body.percent_off);
  if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
    return NextResponse.json(
      { error: "Enter a sale percentage between 1% and 90%." },
      { status: 400 }
    );
  }
  const scope = body.scope ?? "all";
  if (scope !== "all" && scope !== "items" && scope !== "categories") {
    return NextResponse.json({ error: "Choose all items, chosen items, or categories." }, { status: 400 });
  }
  const productIds = parseUuidArray(body.product_ids);
  const categoryIds = parseUuidArray(body.category_ids);
  if (!productIds || !categoryIds) {
    return NextResponse.json({ error: "Selected items or categories are not valid." }, { status: 400 });
  }
  if (scope === "items" && productIds.length === 0) {
    return NextResponse.json({ error: "Pick at least one item for this sale." }, { status: 400 });
  }
  if (scope === "categories" && categoryIds.length === 0) {
    return NextResponse.json({ error: "Pick at least one category for this sale." }, { status: 400 });
  }

  const startsAt = body.starts_at ? new Date(String(body.starts_at)) : new Date();
  if (Number.isNaN(startsAt.getTime())) {
    return NextResponse.json({ error: "Start date is not valid." }, { status: 400 });
  }
  let endsAtIso: string | null = null;
  if (body.ends_at !== undefined && body.ends_at !== null && body.ends_at !== "") {
    const endsAt = new Date(String(body.ends_at));
    if (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json({ error: "End date must be after the start date." }, { status: 400 });
    }
    endsAtIso = endsAt.toISOString();
  }

  const { data: sale, error } = await access.admin
    .from("stall_sales")
    .insert({
      store_id: storeId,
      created_by: access.user.id,
      name,
      percent_off: Math.round(pct * 100) / 100,
      scope,
      product_ids: scope === "items" ? productIds : [],
      category_ids: scope === "categories" ? categoryIds : [],
      starts_at: startsAt.toISOString(),
      ends_at: endsAtIso,
      is_active: body.is_active !== false,
    })
    .select(SELECT_COLUMNS)
    .single();

  if (error || !sale) {
    return NextResponse.json({ error: "Could not save this stall sale." }, { status: 400 });
  }

  return access.logSaved(NextResponse.json({ sale }, { status: 201 }));
}
