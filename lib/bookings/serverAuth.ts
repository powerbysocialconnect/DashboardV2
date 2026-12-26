import { NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { canUseBookingsAddon, storeHasBookingsAddon } from "./addon";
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

/**
 * The website that the signed-in owner manages. Without the add-on an owner keeps their existing
 * bookings and clients; anything that adds or changes what can be booked asks for `needsAddon`.
 */
export async function requireBookingDashboardStore({ needsAddon = false }: { needsAddon?: boolean } = {}) {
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
    .select("id, owner_id, name, subdomain, current_plan_name, stripe_account_id, contact_email, public_status, lane, branding, bookings_addon_active, bookings_addon_admin_grant")
    .eq("id", storeId)
    .maybeSingle();

  if (storeErr || !store) {
    throw new BookingApiError("Website not found.", 404, "STORE_NOT_FOUND");
  }

  if (!storeHasBookingsAddon(store)) {
    // Bookings that exist stay manageable after the add-on ends, on a website only.
    const mayRead = !needsAddon && canUseBookingsAddon(store) && (await hasBookingData(admin, store.id));
    if (!mayRead) {
      throw new BookingApiError("Bookings is a paid add-on, and it is not on for this website.", 403, "ADDON_REQUIRED");
    }
  }

  return { user, store, admin };
}

/** Whether this website ever used bookings. */
export async function hasBookingData(admin: ReturnType<typeof createAdminClient>, storeId: string): Promise<boolean> {
  const { data, error } = await admin.from("booking_settings").select("store_id").eq("store_id", storeId).maybeSingle();
  if (error) throw new BookingApiError("Could not load bookings right now. Please try again.", 500, "INTERNAL_ERROR");
  return Boolean(data);
}

export async function resolvePublicBookingStore(subdomain: string) {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.store) {
    throw new BookingApiError("Website not found.", 404, "NOT_FOUND");
  }
  if (!access.client || access.state !== "active") {
    throw new BookingApiError("This website is not open for bookings right now.", 403, "SITE_CLOSED");
  }
  if (!storeHasBookingsAddon(access.store)) {
    throw new BookingApiError("Bookings are not enabled on this website.", 404, "ADDON_REQUIRED");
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
