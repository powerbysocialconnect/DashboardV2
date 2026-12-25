import { NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { planHasBookings } from "./plan";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";

export class BookingApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, status = 400, code = "BAD_REQUEST", details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function bookingErrorResponse(err: unknown) {
  if (err instanceof BookingApiError) {
    return NextResponse.json(
      { error: err.message, code: err.code, ...(err.details ?? {}) },
      { status: err.status }
    );
  }
  const message = err instanceof Error ? err.message : "Unexpected booking error";
  if (message.includes("SLOT_TAKEN") || message.includes("bookings_no_staff_overlap")) {
    return NextResponse.json({ error: "That time is no longer available.", code: "SLOT_TAKEN" }, { status: 409 });
  }
  if (message.includes("TIME_BLOCK_CONFLICT")) {
    return NextResponse.json({ error: "This time overlaps an existing booking.", code: "TIME_BLOCK_CONFLICT" }, { status: 409 });
  }
  if (message.includes("HOLD_LIMIT_REACHED")) {
    return NextResponse.json({ error: "Too many active booking holds. Please finish or wait for an existing hold.", code: "HOLD_LIMIT_REACHED" }, { status: 429 });
  }
  if (message.includes("CLIENT_HAS_UPCOMING_BOOKINGS")) {
    return NextResponse.json({ error: "Cancel upcoming appointments for this client before deleting their details.", code: "CLIENT_HAS_UPCOMING_BOOKINGS" }, { status: 409 });
  }
  if (message.includes("REFUND_EXCEEDS_PAID")) {
    return NextResponse.json({ error: "Refund exceeds the remaining paid balance.", code: "REFUND_EXCEEDS_PAID" }, { status: 409 });
  }
  console.error("[bookings/api] internal error:", err);
  return NextResponse.json({ error: "Something went wrong. Please try again.", code: "INTERNAL_ERROR" }, { status: 500 });
}

export async function requireBookingDashboardStore() {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    throw new BookingApiError("Sign in to manage bookings.", 401, "UNAUTHORIZED");
  }

  const admin = createAdminClient();
  const { storeId } = await resolveDashboardStoreId(user.id, admin);
  if (!storeId) {
    throw new BookingApiError("No website selected.", 404, "STORE_NOT_FOUND");
  }

  const { data: store, error: storeErr } = await admin
    .from("stores")
    .select("id, owner_id, name, subdomain, current_plan_name, stripe_account_id, contact_email, public_status")
    .eq("id", storeId)
    .maybeSingle();

  if (storeErr || !store) {
    throw new BookingApiError("Website not found.", 404, "STORE_NOT_FOUND");
  }

  if (!planHasBookings(store.current_plan_name)) {
    throw new BookingApiError(
      "Bookings are available on the Website + Bookings + Blog plan.",
      403,
      "PLAN_REQUIRED"
    );
  }

  return { user, store, admin };
}

export async function resolvePublicBookingStore(subdomain: string) {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.store) {
    throw new BookingApiError("Website not found.", 404, "NOT_FOUND");
  }
  if (!access.client || access.state !== "active") {
    throw new BookingApiError("This website is not open for bookings right now.", 403, "SITE_CLOSED");
  }
  if (!planHasBookings(access.store.current_plan_name)) {
    throw new BookingApiError("Bookings are not enabled on this website.", 404, "PLAN_REQUIRED");
  }
  const admin = createAdminClient();
  const [{ data: settings }, { data: storeRow }] = await Promise.all([
    admin
      .from("booking_settings")
      .select("*")
      .eq("store_id", access.store.id)
      .maybeSingle(),
    admin
      .from("stores")
      .select("stripe_account_id, contact_email")
      .eq("id", access.store.id)
      .maybeSingle(),
  ]);

  if (!settings?.enabled) {
    throw new BookingApiError("Online bookings are currently paused.", 404, "BOOKINGS_DISABLED");
  }

  return {
    access,
    store: {
      ...access.store,
      stripe_account_id: storeRow?.stripe_account_id ?? (access.store as any).stripe_account_id ?? null,
      contact_email: storeRow?.contact_email ?? (access.store as any).contact_email ?? null,
    },
    settings,
    admin,
  };
}
