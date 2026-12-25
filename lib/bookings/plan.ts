import { getPlan } from "@/lib/billing/plans";

/**
 * Whether a plan includes the appointment booking system.
 * Only `website-bookings-blog` (£70) includes bookings in v1.
 * `website-store-blog` (£89) stays false unless explicitly approved.
 */
export function planHasBookings(planName: string | null | undefined): boolean {
  return Boolean(getPlan(planName).features?.bookings);
}
