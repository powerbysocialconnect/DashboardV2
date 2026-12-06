import type { SupabaseClient } from "@supabase/supabase-js";

export const DISCOUNT_VALIDATE_COLUMNS =
  "id, code, type, value, percentage, amount, free_shipping, currency, min_order_amount, max_uses, uses_count, usage_limit, starts_at, expires_at, is_active, stripe_coupon_id";

export type DiscountValidationReason =
  | "INVALID_DISCOUNT"
  | "DISCOUNT_EXPIRED"
  | "DISCOUNT_LIMIT_REACHED"
  | "DISCOUNT_NOT_YET_ACTIVE";

export type DiscountValidationResult =
  | {
      valid: true;
      discount: {
        id: string;
        code: string;
        type: string;
        value: number;
        min_order_amount: number | null;
      };
    }
  | {
      valid: false;
      reason: DiscountValidationReason;
      message: string;
    };

/**
 * Validates an active discount code scoped to `storeId` using an admin/service client
 * after the caller has already verified store public access via `assertStorePublic`.
 */
export async function lookupAndValidateDiscount(
  admin: Pick<SupabaseClient, "from">,
  storeId: string,
  rawCode: string
): Promise<DiscountValidationResult> {
  const { data: discount, error } = await admin
    .from("discounts")
    .select(DISCOUNT_VALIDATE_COLUMNS)
    .eq("store_id", storeId)
    .eq("code", rawCode.trim().toUpperCase())
    .eq("is_active", true)
    .maybeSingle();

  if (error || !discount) {
    return {
      valid: false,
      reason: "INVALID_DISCOUNT",
      message: "Invalid or inactive discount code",
    };
  }

  const now = new Date();
  if (discount.expires_at && new Date(discount.expires_at) < now) {
    return {
      valid: false,
      reason: "DISCOUNT_EXPIRED",
      message: "This discount code has expired",
    };
  }

  if (discount.max_uses && (discount.uses_count ?? 0) >= discount.max_uses) {
    return {
      valid: false,
      reason: "DISCOUNT_LIMIT_REACHED",
      message: "This discount code has reached its usage limit",
    };
  }

  if (discount.starts_at && new Date(discount.starts_at) > now) {
    return {
      valid: false,
      reason: "DISCOUNT_NOT_YET_ACTIVE",
      message: "This discount code is not yet active",
    };
  }

  return {
    valid: true,
    discount: {
      id: discount.id,
      code: discount.code,
      type: discount.type,
      value: discount.value,
      min_order_amount: discount.min_order_amount ?? null,
    },
  };
}
