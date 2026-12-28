import type { SupabaseClient } from "@supabase/supabase-js";
import { sendResendEmail, type ResendSendResult } from "@/lib/email/resend";
import type { BookingRecord } from "./types";
import { buildBookingIcs } from "./ics";
import { formatMoneyMinor } from "./rules";
import { deriveManageToken, verifyManageTokenHash } from "./rules.server";
import { getLocalDateParts, getTimezoneShortName, pad2 } from "./timezone";

export type BookingEmailType =
  | "client_requested"
  | "client_confirmed"
  | "client_moved"
  | "client_cancelled"
  | "client_request_expired"
  | "client_late_payment_refunded"
  | "owner_new_booking"
  | "owner_moved"
  | "owner_cancelled"
  | "owner_late_payment_refunded";

export interface BookingEmailDeps {
  sendEmail?: typeof sendResendEmail;
  sleep?: (ms: number) => Promise<void>;
}

function formatBookingDateTimeLocal(startsAtIso: string, tz: string): string {
  const ms = Date.parse(startsAtIso);
  const p = getLocalDateParts(ms, tz);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day));
  const dateLabel = d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const tzName = getTimezoneShortName(ms, tz);
  return `${dateLabel} at ${pad2(p.hour)}:${pad2(p.minute)} (${tzName})`;
}

export function buildVerifiedManageUrl(
  booking: Pick<BookingRecord, "id" | "manage_token_version" | "manage_token_hash">,
  siteOrigin: string
): string | null {
  if (!booking.manage_token_hash) return null;
  const token = deriveManageToken(booking.id, booking.manage_token_version);
  if (!verifyManageTokenHash(token, booking.manage_token_hash)) return null;
  const origin = siteOrigin.replace(/\/+$/, "");
  return `${origin}/book/manage/${token}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmailContent(opts: {
  type: BookingEmailType;
  booking: BookingRecord;
  websiteName: string;
  manageUrl: string | null;
  refundAmountMinor?: number;
  refundSucceeded?: boolean;
  refundPermanentlyFailed?: boolean;
}): { subject: string; text: string; html: string; icsMethod?: "REQUEST" | "CANCEL" } {
  const {
    type,
    booking,
    websiteName,
    manageUrl,
    refundAmountMinor,
    refundSucceeded,
    refundPermanentlyFailed,
  } = opts;
  const when = formatBookingDateTimeLocal(booking.starts_at, booking.timezone_snapshot);
  const priceText =
    booking.service_price_type_snapshot === "free"
      ? "Free"
      : `${booking.service_price_type_snapshot === "from" ? "From " : ""}${formatMoneyMinor(
          booking.total_price_minor,
          booking.currency
        )}`;
  const depositLine =
    booking.paid_amount_minor > 0
      ? `Deposit paid: ${formatMoneyMinor(booking.paid_amount_minor, booking.currency)}`
      : null;

  let subject = "";
  let headline = "";
  let intro = "";
  let icsMethod: "REQUEST" | "CANCEL" | undefined;

  switch (type) {
    case "client_requested":
      subject = `Booking request received — ${websiteName} (${booking.reference})`;
      headline = "Your booking request has been received";
      intro = `${websiteName} reviews requests before confirming. We will email you as soon as they respond.`;
      break;
    case "client_confirmed":
      subject = `Booking confirmed — ${websiteName} (${booking.reference})`;
      headline = "Your appointment is confirmed";
      intro = `We look forward to seeing you at ${websiteName}. An Add to calendar file is attached.`;
      icsMethod = "REQUEST";
      break;
    case "client_moved":
      subject = `Appointment moved — ${websiteName} (${booking.reference})`;
      headline = "Your appointment time has been updated";
      intro = `Your booking with ${websiteName} has been moved to the new time below. An updated calendar file is attached.`;
      icsMethod = "REQUEST";
      break;
    case "client_cancelled":
      subject = `Booking cancelled — ${websiteName} (${booking.reference})`;
      headline = "Your appointment has been cancelled";
      intro =
        refundAmountMinor && refundAmountMinor > 0
          ? `Your booking with ${websiteName} is cancelled. A refund of ${formatMoneyMinor(
              refundAmountMinor,
              booking.currency
            )} has been issued to your card.`
          : `Your booking with ${websiteName} has been cancelled.`;
      icsMethod = "CANCEL";
      break;
    case "client_request_expired": {
      subject = `Booking request expired — ${websiteName} (${booking.reference})`;
      headline = "Your booking request has expired";
      const paidMinor = refundAmountMinor ?? booking.paid_amount_minor;
      if (booking.paid_amount_minor > 0 && paidMinor > 0) {
        const formatted = formatMoneyMinor(paidMinor, booking.currency);
        if (refundSucceeded) {
          intro = `${websiteName} did not answer your booking request in time, so the time is no longer held. Your deposit of ${formatted} has been refunded to your card.`;
        } else if (refundPermanentlyFailed) {
          intro = `${websiteName} did not answer your booking request in time, so the time is no longer held. The refund of your ${formatted} deposit could not be completed yet. Please contact ${websiteName} so they can arrange it.`;
        } else {
          intro = `${websiteName} did not answer your booking request in time, so the time is no longer held. Your deposit of ${formatted} is being refunded to your card.`;
        }
      } else {
        intro = `${websiteName} did not answer your booking request in time, so the time is no longer held.`;
      }
      break;
    }
    case "client_late_payment_refunded":
      subject = `Deposit refunded — ${websiteName} (${booking.reference})`;
      headline = "Your slot was no longer free — deposit refunded";
      intro = `Your payment arrived after the hold ended and the time was no longer free (or the booking had been cancelled). We have automatically refunded ${formatMoneyMinor(
        refundAmountMinor ?? booking.paid_amount_minor,
        booking.currency
      )} to your card.`;
      break;
    case "owner_new_booking":
      subject = `New booking ${booking.reference} — ${booking.client_name_snapshot}`;
      headline =
        booking.status === "pending_approval"
          ? "New booking request awaiting approval"
          : "New confirmed booking";
      intro = `${booking.client_name_snapshot} booked ${booking.service_name_snapshot} on your website ${websiteName}.`;
      break;
    case "owner_moved":
      subject = `Booking moved ${booking.reference} — ${booking.client_name_snapshot}`;
      headline = "A booking was rescheduled";
      intro = `${booking.client_name_snapshot}'s appointment on ${websiteName} was moved to the new time below.`;
      break;
    case "owner_cancelled":
      subject = `Booking cancelled ${booking.reference} — ${booking.client_name_snapshot}`;
      headline = "A booking was cancelled";
      intro = `${booking.client_name_snapshot}'s appointment on ${websiteName} was cancelled (${booking.cancelled_by ?? "client"}).`;
      break;
    case "owner_late_payment_refunded":
      subject = `Late payment auto-refunded — ${booking.reference}`;
      headline = "A late deposit payment was automatically refunded";
      intro = `A Stripe payment arrived for ${booking.reference} (${booking.client_name_snapshot}) after the hold expired or the booking was cancelled. The full amount (${formatMoneyMinor(
        refundAmountMinor ?? booking.paid_amount_minor,
        booking.currency
      )}) has been automatically refunded.`;
      break;
  }

  const details = [
    `Reference: ${booking.reference}`,
    `Service: ${booking.service_name_snapshot}`,
    `With: ${booking.staff_name_snapshot}`,
    `When: ${when}`,
    `Price: ${priceText}`,
    ...(depositLine ? [depositLine] : []),
  ];

  const textLines = [
    headline,
    "",
    intro,
    "",
    ...details,
    ...(manageUrl && type.startsWith("client_") && type !== "client_late_payment_refunded"
      ? ["", `Manage or cancel your booking: ${manageUrl}`]
      : []),
  ];

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #1a1816; line-height: 1.55;">
      <p style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #6b6560; margin: 0 0 8px;">${escapeHtml(websiteName)}</p>
      <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">${escapeHtml(headline)}</h1>
      <p style="margin: 0 0 20px; color: #3a3531;">${escapeHtml(intro)}</p>
      <div style="border-top: 1px solid #e5e0d8; border-bottom: 1px solid #e5e0d8; padding: 14px 0; margin-bottom: 20px;">
        ${details.map((d) => `<p style="margin: 4px 0; font-size: 14px;">${escapeHtml(d)}</p>`).join("")}
      </div>
      ${
        manageUrl && type.startsWith("client_") && type !== "client_late_payment_refunded"
          ? `<p style="margin: 0 0 16px;"><a href="${escapeHtml(manageUrl)}" style="display: inline-block; background: #1a1816; color: #ffffff; text-decoration: none; padding: 10px 18px; font-size: 14px;">Manage booking</a></p>`
          : ""
      }
    </div>
  `.trim();

  return { subject, text: textLines.join("\n"), html, icsMethod };
}

/**
 * Exact-once + retryable booking email dispatcher backed by `booking_notifications`.
 */
export async function sendBookingEmailOnce(opts: {
  supabase: SupabaseClient;
  booking: BookingRecord;
  websiteName: string;
  siteOrigin: string;
  type: BookingEmailType;
  recipient: string | null | undefined;
  dedupKey: string;
  refundAmountMinor?: number;
  refundSucceeded?: boolean;
  refundPermanentlyFailed?: boolean;
  inRunRetryDelaysMs?: number[];
  canRetry?: (delayMs: number) => boolean;
  deps?: BookingEmailDeps;
}): Promise<{ sent: boolean; skipped?: boolean; retryable?: boolean; error?: string }> {
  const recipient = opts.recipient?.trim();
  if (!recipient) return { sent: false, skipped: true };

  // 1. Atomic claim via SECURITY DEFINER RPC
  const { data: claimRows, error: claimError } = await opts.supabase.rpc(
    "claim_booking_notification",
    {
      p_store_id: opts.booking.store_id,
      p_booking_id: opts.booking.id,
      p_channel: "email",
      p_notification_type: opts.type,
      p_dedup_key: opts.dedupKey,
      p_recipient: recipient,
    }
  );

  if (claimError) {
    console.error("[bookings/emails] claim failed:", claimError.message);
    return { sent: false, retryable: true, error: claimError.message };
  }

  const claim = Array.isArray(claimRows) ? claimRows[0] : claimRows;
  if (!claim?.claimed) {
    return { sent: false, skipped: true };
  }

  const notificationId = claim.notification_id as string;
  const attempts = Number(claim.attempts ?? 1);
  const manageUrl = buildVerifiedManageUrl(opts.booking, opts.siteOrigin);
  const content = buildEmailContent({
    type: opts.type,
    booking: opts.booking,
    websiteName: opts.websiteName,
    manageUrl,
    refundAmountMinor: opts.refundAmountMinor,
    refundSucceeded: opts.refundSucceeded,
    refundPermanentlyFailed: opts.refundPermanentlyFailed,
  });

  const attachments = content.icsMethod
    ? [
        {
          filename: `booking-${opts.booking.reference.toLowerCase()}.ics`,
          content: Buffer.from(
            buildBookingIcs({
              booking: opts.booking,
              websiteName: opts.websiteName,
              method: content.icsMethod,
              manageUrl,
            }),
            "utf8"
          ).toString("base64"),
          content_type: `text/calendar; charset=utf-8; method=${content.icsMethod}`,
        },
      ]
    : undefined;

  const sender = opts.deps?.sendEmail ?? sendResendEmail;
  const sleepFn =
    opts.deps?.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const retryDelays = opts.inRunRetryDelaysMs ?? [];
  const emailPayload = {
    to: recipient,
    subject: content.subject,
    text: content.text,
    html: content.html,
    idempotencyKey: `booking:${notificationId}`,
    attachments,
  };

  let result: ResendSendResult = await sender(emailPayload);
  const isResultUnknown = (r: ResendSendResult) =>
    !r.ok && (Boolean(r.outcomeUnknown) || (typeof r.status === "number" && r.status >= 500));
  let everOutcomeUnknown = isResultUnknown(result);

  // Short in-run retry for temporary provider errors only, reusing the exact same
  // notificationId lease and Resend Idempotency-Key so it cannot double-send.
  for (let i = 0; !result.ok && result.retryable && i < retryDelays.length; i += 1) {
    const delayMs = retryDelays[i];
    if (opts.canRetry && !opts.canRetry(delayMs)) break;
    if (delayMs > 0) {
      await sleepFn(delayMs);
    }
    result = await sender(emailPayload);
    if (isResultUnknown(result)) {
      everOutcomeUnknown = true;
    }
  }

  if (result.ok) {
    await opts.supabase
      .from("booking_notifications")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
        provider_message_id: result.id ?? null,
        lease_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", notificationId);
    return { sent: true };
  }

  const retryable = Boolean(result.retryable);
  const backoffMins = Math.pow(2, Math.min(attempts, 6));
  const nextRetryAt = retryable
    ? new Date(Date.now() + backoffMins * 60_000).toISOString()
    : null;

  if (everOutcomeUnknown) {
    // Once ANY attempt had an unknown outcome (timeout / network error / 5xx), latch outcome_unknown = true
    // and keep status = "pending" so retries stay strictly inside Resend's 23h idempotency window.
    await opts.supabase
      .from("booking_notifications")
      .update({
        status: "pending",
        retryable: true,
        outcome_unknown: true,
        lease_until: nextRetryAt ?? new Date(Date.now() + 2 * 60_000).toISOString(),
        next_retry_at: nextRetryAt,
        last_error: result.error ?? "Email send outcome unknown",
        updated_at: new Date().toISOString(),
      })
      .eq("id", notificationId);
  } else {
    // Deliberately omit outcome_unknown so a sticky true from an earlier run is never cleared.
    await opts.supabase
      .from("booking_notifications")
      .update({
        status: "failed",
        retryable,
        lease_until: null,
        next_retry_at: nextRetryAt,
        last_error: result.error ?? "Email send failed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", notificationId);
  }

  return { sent: false, retryable, error: result.error };
}
