import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { isStallStore, stallHasFeature } from "@/lib/stalls/plans";
import {
  DISCOUNT_CODES_REQUIRES_PRO_ERROR,
  parseStallDiscountInput,
} from "@/lib/stalls/discounts";

type Props = { params: Promise<{ id: string; discountId: string }> };

const SELECT_COLUMNS =
  "id, store_id, code, description, type, value, min_order_amount, max_uses, uses_count, starts_at, expires_at, is_active, created_at, updated_at";

async function openStall(storeId: string, discountId: string, logAs?: { area: string; detail?: string }) {
  if (!isUuid(storeId) || !isUuid(discountId)) {
    return { error: NextResponse.json({ error: "Discount code not found." }, { status: 404 }) } as const;
  }
  const access = await assertStoreOwnerOrAdmin(storeId, logAs);
  if ("error" in access) {
    return { error: NextResponse.json({ error: access.error }, { status: access.status }) } as const;
  }
  const { data: store } = await access.admin
    .from("stores")
    .select("id, owner_id, lane, branding, current_plan_name")
    .eq("id", storeId)
    .maybeSingle();
  if (!store || !isStallStore(store)) {
    return { error: NextResponse.json({ error: "This is not a stall." }, { status: 404 }) } as const;
  }
  return { access, store } as const;
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-discounts/[discountId]
 * Edits or toggles a stall discount code. Refuses Basic and Plus stalls with 403.
 */
export async function PATCH(request: NextRequest, props: Props) {
  const { id: storeId, discountId } = await props.params;
  const opened = await openStall(storeId, discountId, {
    area: "Discount codes",
    detail: "Updated a stall discount code",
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

  const { data: existing } = await access.admin
    .from("stall_discounts")
    .select(SELECT_COLUMNS)
    .eq("id", discountId)
    .eq("store_id", storeId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Discount code not found." }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // Pass existing type if only value is being updated so percentage <= 100 validation stays exact.
  const mergedForValidation =
    body && typeof body === "object"
      ? {
          ...body,
          ...(body.value !== undefined && body.type === undefined ? { type: existing.type } : {}),
        }
      : body;
  const parsed = parseStallDiscountInput(mergedForValidation, { partial: true });
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const nextStarts = parsed.data.starts_at !== undefined ? parsed.data.starts_at : existing.starts_at;
  const nextExpires = parsed.data.expires_at !== undefined ? parsed.data.expires_at : existing.expires_at;
  if (nextStarts && nextExpires && new Date(nextExpires) <= new Date(nextStarts)) {
    return NextResponse.json({ error: "Expiry date must be after the start date." }, { status: 400 });
  }

  const { data: discount, error } = await access.admin
    .from("stall_discounts")
    .update({
      ...parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", discountId)
    .eq("store_id", storeId)
    .select(SELECT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "You already have a discount code with that name on this stall." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Could not update this discount code." }, { status: 400 });
  }

  return access.logSaved(NextResponse.json({ discount }));
}

/**
 * DELETE /api/dashboard/stores/[id]/stall-discounts/[discountId]
 * Deletes a stall discount code (allowed even after downgrade so owners can tidy up).
 */
export async function DELETE(_request: NextRequest, props: Props) {
  const { id: storeId, discountId } = await props.params;
  const opened = await openStall(storeId, discountId, {
    area: "Discount codes",
    detail: "Deleted a stall discount code",
  });
  if ("error" in opened) return opened.error;
  const { access } = opened;

  const { data: deleted, error } = await access.admin
    .from("stall_discounts")
    .delete()
    .eq("id", discountId)
    .eq("store_id", storeId)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not delete this discount code." }, { status: 400 });
  }
  if (!deleted) {
    return NextResponse.json({ error: "Discount code not found." }, { status: 404 });
  }

  return access.logSaved(NextResponse.json({ success: true }));
}
