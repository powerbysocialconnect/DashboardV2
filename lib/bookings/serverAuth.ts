import { NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { planHasBookings } from "./plan";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { BookingApiError, formatBookingErrorPayload } from "./errors";

export { BookingApiError };

export function bookingErrorResponse(err: unknown) {
  const { status, body } = formatBookingErrorPayload(err);
  if (status === 500) {
    console.error("[bookings/api] internal error:", err);
  }
  return NextResponse.json(body, { status });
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
  const [{ data: settings, error: settingsErr }, { data: storeRow, error: storeErr }] = await Promise.all([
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

  if (settingsErr || storeErr) {
    throw new BookingApiError(
      "Could not load booking settings right now. Please try again.",
      500,
      "INTERNAL_ERROR"
    );
  }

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
