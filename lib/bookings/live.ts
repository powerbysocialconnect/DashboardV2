import type { SupabaseClient } from "@supabase/supabase-js";
import { planHasBookings } from "./plan";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isStallStore } from "@/lib/stalls/plans";

export const BOOKING_PATH = "/book";
export const BOOKING_LINK_LABEL = "Booking page";

export interface BookingStoreCandidate {
  id: string;
  lane?: string | null;
  current_plan_name?: string | null;
  branding?: unknown;
}

/**
 * True when a saved relative link points at the website's booking page (/book,
 * /book/, /book?..., or /book#...). External URLs always return false.
 */
export function isBookPath(raw: string | null | undefined): boolean {
  const value = String(raw ?? "").trim();
  if (!value || /^(https?:|mailto:|tel:)/i.test(value)) return false;
  const base = value.split(/[?#]/)[0].replace(/\/+$/, "");
  return base.toLowerCase() === BOOKING_PATH;
}

/**
 * Pure check for whether a store is even eligible to have live bookings before
 * touching the database: must be a website (not a stall or shop) on a plan with
 * bookings.
 */
export function storeCanHaveBookings(store: Omit<BookingStoreCandidate, "id"> | null | undefined): boolean {
  if (!store) return false;
  if (isStallStore(store as Record<string, unknown>)) return false;
  if (!isSiteModeStore(store as Record<string, unknown>)) return false;
  return planHasBookings(store.current_plan_name);
}

/**
 * Single shared server-side rule for "bookings live":
 * website + planHasBookings + booking_settings.enabled.
 * Never queries booking_settings for stalls, stores, or plans without bookings.
 * Fails closed (false) if the read fails so a page never breaks.
 */
export async function isBookingsLive(
  admin: SupabaseClient,
  store: BookingStoreCandidate | null | undefined
): Promise<boolean> {
  if (!store?.id || !storeCanHaveBookings(store)) return false;
  try {
    const { data, error } = await admin
      .from("booking_settings")
      .select("enabled")
      .eq("store_id", store.id)
      .maybeSingle();
    if (error) return false;
    return data?.enabled === true;
  } catch {
    return false;
  }
}

/** Reads the server-derived bookingsLive flag from theme settings on the client. */
export function bookingsLiveFromSettings(settings: Record<string, unknown> | null | undefined): boolean {
  return settings?.bookingsLive === true;
}

export interface BookingLinkTarget {
  type: "page";
  id: "builtin:book";
  label: typeof BOOKING_LINK_LABEL;
  href: typeof BOOKING_PATH;
  subtitle: typeof BOOKING_PATH;
  fixed: true;
}

/**
 * The "Booking page" choice in the link picker (Menus and buttons in the editor).
 * Offered only when bookings are live, and filtered by the owner's search query.
 */
export function bookingLinkTarget(bookingsLive: boolean, query = ""): BookingLinkTarget | null {
  if (!bookingsLive) return null;
  const q = query.trim().toLowerCase();
  if (q && !BOOKING_LINK_LABEL.toLowerCase().includes(q) && !BOOKING_PATH.includes(q)) {
    return null;
  }
  return {
    type: "page",
    id: "builtin:book",
    label: BOOKING_LINK_LABEL,
    href: BOOKING_PATH,
    subtitle: BOOKING_PATH,
    fixed: true,
  };
}
