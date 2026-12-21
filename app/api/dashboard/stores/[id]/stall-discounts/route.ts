import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { isStallStore, stallHasFeature } from "@/lib/stalls/plans";
import {
  DISCOUNT_CODES_REQUIRES_PRO_ERROR,
  parseStallDiscountInput,
} from "@/lib/stalls/discounts";

type Props = { params: Promise<{ id: string }> };

const SELECT_COLUMNS =
  "id, store_id, code, description, type, value, min_order_amount, max_uses, uses_count, starts_at, expires_at, is_active, created_at, updated_at";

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
    .select("id, owner_id, lane, branding, current_plan_name, currency")
    .eq("id", storeId)
    .maybeSingle();
  if (!store || !isStallStore(store)) {
    return { error: NextResponse.json({ error: "This is not a stall." }, { status: 404 }) } as const;
  }
  return { access, store } as const;
}

/**
 * GET /api/dashboard/stores/[id]/stall-discounts
 * Lists this stall's discount codes (even after downgrade, so owners see switched-off codes)
 * along with the server-derived `allowed` Pro entitlement flag.
 */
export async function GET(_request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId);
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  const { data: discounts, error } = await access.admin
    .from("stall_discounts")
    .select(SELECT_COLUMNS)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load discount codes." }, { status: 500 });
  }

  return NextResponse.json({
    allowed: stallHasFeature(store.current_plan_name, "discountCodes"),
    currency: store.currency || "GBP",
    discounts: discounts ?? [],
  });
}

/**
 * POST /api/dashboard/stores/[id]/stall-discounts
 * Creates a new Pro-only stall discount code. Basic and Plus stalls are refused with 403.
 */
export async function POST(request: NextRequest, props: Props) {
  const { id: storeId } = await props.params;
  const opened = await openStall(storeId, {
    area: "Discount codes",
    detail: "Created a stall discount code",
  });
  if ("error" in opened) return opened.error;
  const { access, store } = opened;

  if (!stallHasFeature(store.current_plan_name, "discountCodes")) {
    return NextResponse.json(
      {
        error: DISCOUNT_CODES_REQUIRES_PRO_ERROR,
        code: "DISCOUNT_CODES_REQUIRES_PRO",
        requiresUpgrade: true,
        requiredPlan: "Stall Pro",
      },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseStallDiscountInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data: discount, error } = await access.admin
    .from("stall_discounts")
    .insert({
      store_id: storeId,
      created_by: access.user.id,
      ...parsed.data,
    })
    .select(SELECT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "You already have a discount code with that name on this stall." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Could not save this discount code." }, { status: 400 });
  }

  return access.logSaved(NextResponse.json({ discount }, { status: 201 }));
}
