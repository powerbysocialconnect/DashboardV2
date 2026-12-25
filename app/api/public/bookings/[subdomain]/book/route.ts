import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { bookingErrorResponse, BookingApiError, resolvePublicBookingStore } from "@/lib/bookings/serverAuth";
import {
  checkBookingRateLimit,
  findNearestFreeSlots,
  findOrCreateClientSafe,
  loadStoreAvailabilityData,
  rankStaffForDate,
} from "@/lib/bookings/db";
import {
  calculateBookingPriceAndDeposit,
  deriveManageToken,
  generateBookingReference,
  hashClientIp,
  hashManageToken,
} from "@/lib/bookings/rules";
import { createBookingDepositCheckoutSession, resolveOwnerNotificationEmail } from "@/lib/bookings/payments";
import { buildVerifiedManageUrl, sendBookingEmailOnce } from "@/lib/bookings/emails";
import { getLocalDateParts } from "@/lib/bookings/timezone";
import type { BookingRecord } from "@/lib/bookings/types";

export const dynamic = "force-dynamic";

const PublicBookSchema = z.object({
  serviceId: z.string().uuid(),
  addonIds: z.array(z.string().uuid()).max(20).optional().default([]),
  staffId: z.string().min(1), // UUID or "any"
  startsAtIso: z.string().datetime(),
  clientName: z.string().trim().min(1, "Please enter your name.").max(120),
  clientEmail: z.string().trim().email("Please enter a valid email address.").max(160),
  clientPhone: z.string().trim().max(40).optional().default(""),
  clientNotes: z.string().trim().max(1000).optional().default(""),
  pc_hp: z.string().optional().default(""), // Honeypot field (never named "website")
});

export async function POST(request: NextRequest, props: { params: Promise<{ subdomain: string }> }) {
  try {
    const { subdomain } = await props.params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!checkBookingRateLimit(`book:${subdomain}:${ip}`, 15, 10 * 60_000)) {
      throw new BookingApiError("Too many booking attempts. Please wait a few minutes.", 429, "RATE_LIMITED");
    }

    const { store, settings, admin } = await resolvePublicBookingStore(subdomain);
    const body = await request.json().catch(() => null);
    const parsed = PublicBookSchema.safeParse(body);
    if (!parsed.success) {
      throw new BookingApiError(parsed.error.issues[0]?.message || "Please check your booking details.", 400);
    }
    const data = parsed.data;

    // Silent honeypot rejection
    if (data.pc_hp.trim().length > 0) {
      throw new BookingApiError("Unable to process booking request.", 400, "SPAM_REJECTED");
    }

    const startsAtMs = Date.parse(data.startsAtIso);
    const localDateKey = getLocalDateParts(startsAtMs, settings.timezone).dateKey;

    // Revalidate availability server-side (covers opening hours, closures, staff hours, breaks, notice, holds, blocks)
    const { service, addons, eligibleStaff, availability } = await loadStoreAvailabilityData({
      storeId: store.id,
      serviceId: data.serviceId,
      addonIds: data.addonIds,
      requestedStaffId: data.staffId === "any" ? "any" : data.staffId,
      fromDate: localDateKey,
      toDate: localDateKey,
      admin,
    });

    const daySlots = availability.slotsByDate[localDateKey] ?? [];
    const matchingSlot = daySlots.find((s) => s.startsAtMs === startsAtMs);
    if (!matchingSlot || matchingSlot.availableStaffIds.length === 0) {
      const nearestSlots = await findNearestFreeSlots({
        storeId: store.id,
        serviceId: data.serviceId,
        addonIds: data.addonIds,
        requestedStaffId: data.staffId === "any" ? "any" : data.staffId,
        aroundDate: localDateKey,
        limit: 6,
        admin,
      });
      return NextResponse.json(
        {
          error: "That time was just taken. Choose one of the nearest free times below.",
          code: "SLOT_TAKEN",
          nearestSlots,
        },
        { status: 409 }
      );
    }

    // Fair "Anyone" ranking with deterministic fallback if a candidate hits 23P01 concurrently
    const availableCandidates = eligibleStaff.filter((s) =>
      matchingSlot.availableStaffIds.includes(s.id)
    );
    const ranked =
      data.staffId === "any"
        ? await rankStaffForDate({
            storeId: store.id,
            dateKey: localDateKey,
            timezone: settings.timezone,
            candidates: availableCandidates.map((s) => ({ id: s.id, sortOrder: s.sort_order })),
            admin,
          })
        : availableCandidates.map((s) => ({ id: s.id, sortOrder: s.sort_order }));

    const clientId = await findOrCreateClientSafe({
      storeId: store.id,
      email: data.clientEmail,
      name: data.clientName,
      phone: data.clientPhone,
      admin,
    });

    const ipHash = hashClientIp(ip);
    const stripeAccountId = (store as any).stripe_account_id as string | null;

    let createdBooking: BookingRecord | null = null;
    let lastError: any = null;

    for (const candidate of ranked) {
      const staffMember = eligibleStaff.find((s) => s.id === candidate.id)!;
      const baseDuration = staffMember.duration_mins_override ?? service.duration_mins;
      const totalDurationMins =
        baseDuration + addons.reduce((acc, a) => acc + a.extra_duration_mins, 0);
      const endsAtMs = startsAtMs + totalDurationMins * 60_000;

      const price = calculateBookingPriceAndDeposit({
        priceType: service.price_type,
        basePriceMinor: service.price_minor,
        staffPriceOverrideMinor: staffMember.price_minor_override,
        addonsPriceMinor: addons.map((a) => a.extra_price_minor),
        depositType: settings.deposit_type,
        depositValue: settings.deposit_value,
        currency: settings.currency,
      });

      if (price.belowStripeMinimum) {
        throw new BookingApiError(
          "The configured deposit for this service is below the card payment minimum. Please contact the website owner.",
          400,
          "DEPOSIT_BELOW_MINIMUM"
        );
      }

      const needsDeposit = price.depositAmountMinor > 0;
      if (needsDeposit && !stripeAccountId) {
        throw new BookingApiError(
          "Online deposit payments are not connected for this website yet.",
          400,
          "STRIPE_NOT_CONNECTED"
        );
      }

      const initialStatus = needsDeposit
        ? "held"
        : settings.approval_mode === "manual"
          ? "pending_approval"
          : "confirmed";
      const holdExpiresAt = needsDeposit
        ? new Date(Date.now() + settings.hold_duration_mins * 60_000).toISOString()
        : null;
      const approvalExpiresAt =
        initialStatus === "pending_approval"
          ? new Date(
              Math.min(
                Date.now() + settings.approval_expiry_hours * 3600_000,
                startsAtMs
              )
            ).toISOString()
          : null;

      const bookingId = crypto.randomUUID();
      const manageToken = deriveManageToken(bookingId, 1);
      const manageHash = hashManageToken(manageToken);

      const { data: row, error } = await admin.rpc("create_booking_atomic", {
        p_id: bookingId,
        p_store_id: store.id,
        p_reference: generateBookingReference(),
        p_client_id: clientId,
        p_staff_id: staffMember.id,
        p_service_id: service.id,
        p_requested_any_staff: data.staffId === "any",
        p_source: "online",
        p_starts_at: new Date(startsAtMs).toISOString(),
        p_ends_at: new Date(endsAtMs).toISOString(),
        p_buffer_before_mins: service.buffer_before_mins,
        p_buffer_after_mins: service.buffer_after_mins,
        p_timezone_snapshot: settings.timezone,
        p_service_name_snapshot: service.name,
        p_service_price_type_snapshot: service.price_type,
        p_service_price_minor_snapshot: staffMember.price_minor_override ?? service.price_minor,
        p_service_duration_mins_snapshot: baseDuration,
        p_addons_snapshot: addons.map((a) => ({
          id: a.id,
          name: a.name,
          extra_duration_mins: a.extra_duration_mins,
          extra_price_minor: a.extra_price_minor,
        })),
        p_staff_name_snapshot: staffMember.name,
        p_client_name_snapshot: data.clientName,
        p_client_email_snapshot: data.clientEmail.trim().toLowerCase(),
        p_client_phone_snapshot: data.clientPhone,
        p_policy_snapshot: {
          cancel_cutoff_hours: settings.cancel_cutoff_hours,
          reschedule_cutoff_hours: settings.reschedule_cutoff_hours,
          deposit_type: settings.deposit_type,
          deposit_value: settings.deposit_value,
          policy_text: settings.policy_text,
        },
        p_currency: settings.currency,
        p_total_price_minor: price.totalPriceMinor,
        p_deposit_amount_minor: price.depositAmountMinor,
        p_status: initialStatus,
        p_payment_status: needsDeposit ? "unpaid" : "none",
        p_hold_expires_at: holdExpiresAt,
        p_approval_expires_at: approvalExpiresAt,
        p_created_ip_hash: ipHash,
        p_client_notes: data.clientNotes,
        p_private_notes: "",
        p_manage_token_hash: manageHash,
        p_manage_token_expires_at: new Date(endsAtMs + 30 * 86400_000).toISOString(),
        p_actor_type: "visitor",
        p_actor_id: null,
        p_check_time_blocks: true,
        p_enforce_hold_caps: true,
      });

      if (!error && row) {
        createdBooking = row as BookingRecord;
        break;
      }
      lastError = error;
      if (error?.code === "23P01" || error?.message?.includes("SLOT_TAKEN")) {
        continue; // Try next candidate in "Anyone" mode
      }
      break;
    }

    if (!createdBooking) {
      if (lastError?.message?.includes("HOLD_LIMIT_REACHED")) {
        throw new BookingApiError(
          "You already have active booking holds in progress. Please finish or cancel one first.",
          429,
          "HOLD_LIMIT_REACHED"
        );
      }
      const nearestSlots = await findNearestFreeSlots({
        storeId: store.id,
        serviceId: data.serviceId,
        addonIds: data.addonIds,
        requestedStaffId: data.staffId === "any" ? "any" : data.staffId,
        aroundDate: localDateKey,
        limit: 6,
        admin,
      });
      return NextResponse.json(
        {
          error: "That time was just taken. Choose one of the nearest free times below.",
          code: "SLOT_TAKEN",
          nearestSlots,
        },
        { status: 409 }
      );
    }

    const reqOrigin = new URL(request.url).origin;
    const siteOrigin = `${reqOrigin}/store/${store.subdomain}`;
    const manageUrl = buildVerifiedManageUrl(createdBooking, siteOrigin);

    if (createdBooking.status === "held" && stripeAccountId) {
      let session: { id: string; url: string };
      try {
        session = await createBookingDepositCheckoutSession({
          booking: createdBooking,
          stripeAccountId,
          websiteName: store.name,
          successUrl: `${manageUrl}?paid=1`,
          cancelUrl: `${siteOrigin}/book?cancelled=1`,
        });
      } catch (checkoutErr) {
        await admin
          .from("bookings")
          .update({ status: "expired" })
          .eq("store_id", store.id)
          .eq("id", createdBooking.id)
          .eq("status", "held");
        await admin.from("booking_events").insert({
          store_id: store.id,
          booking_id: createdBooking.id,
          event_type: "checkout_creation_failed",
          actor_type: "system",
          from_status: "held",
          to_status: "expired",
          metadata: {
            error: checkoutErr instanceof Error ? checkoutErr.message : String(checkoutErr),
          },
        });
        throw new BookingApiError(
          "Could not start payment right now. Your time slot was released, so please try again.",
          502,
          "CHECKOUT_CREATE_FAILED"
        );
      }
      const { error: sessUpdateErr } = await admin
        .from("bookings")
        .update({ stripe_checkout_session_id: session.id })
        .eq("id", createdBooking.id);
      if (sessUpdateErr) {
        console.error("[bookings/book] failed to save checkout session id:", sessUpdateErr.message);
      }

      return NextResponse.json(
        {
          booking: {
            id: createdBooking.id,
            reference: createdBooking.reference,
            status: createdBooking.status,
            hold_expires_at: createdBooking.hold_expires_at,
          },
          checkoutUrl: session.url,
          manageUrl,
        },
        { status: 201 }
      );
    }

    // No deposit: send confirmation or request email + owner notification
    const ownerEmail = await resolveOwnerNotificationEmail(admin, store as any);
    await Promise.all([
      sendBookingEmailOnce({
        supabase: admin,
        booking: createdBooking,
        websiteName: store.name,
        siteOrigin,
        type: createdBooking.status === "pending_approval" ? "client_requested" : "client_confirmed",
        recipient: createdBooking.client_email_snapshot,
        dedupKey: `booked:${createdBooking.id}`,
      }),
      sendBookingEmailOnce({
        supabase: admin,
        booking: createdBooking,
        websiteName: store.name,
        siteOrigin,
        type: "owner_new_booking",
        recipient: ownerEmail,
        dedupKey: `booked:${createdBooking.id}`,
      }),
    ]);

    return NextResponse.json(
      {
        booking: {
          id: createdBooking.id,
          reference: createdBooking.reference,
          status: createdBooking.status,
          starts_at: createdBooking.starts_at,
          ends_at: createdBooking.ends_at,
          timezone_snapshot: createdBooking.timezone_snapshot,
          service_name_snapshot: createdBooking.service_name_snapshot,
          staff_name_snapshot: createdBooking.staff_name_snapshot,
          total_price_minor: createdBooking.total_price_minor,
          currency: createdBooking.currency,
        },
        manageUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    return bookingErrorResponse(err);
  }
}
