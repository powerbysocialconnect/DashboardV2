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

export function formatBookingErrorPayload(err: unknown): {
  status: number;
  body: Record<string, unknown>;
} {
  if (err instanceof BookingApiError) {
    return {
      status: err.status,
      body: { error: err.message, code: err.code, ...(err.details ?? {}) },
    };
  }
  const message = err instanceof Error ? err.message : "Unexpected booking error";
  if (message.includes("SLOT_TAKEN") || message.includes("bookings_no_staff_overlap")) {
    return { status: 409, body: { error: "That time is no longer available.", code: "SLOT_TAKEN" } };
  }
  if (message.includes("TIME_BLOCK_CONFLICT")) {
    return { status: 409, body: { error: "This time overlaps an existing booking.", code: "TIME_BLOCK_CONFLICT" } };
  }
  if (message.includes("HOLD_LIMIT_REACHED")) {
    return {
      status: 429,
      body: { error: "Too many active booking holds. Please finish or wait for an existing hold.", code: "HOLD_LIMIT_REACHED" },
    };
  }
  if (message.includes("CLIENT_HAS_UPCOMING_BOOKINGS")) {
    return {
      status: 409,
      body: { error: "Cancel upcoming appointments for this client before deleting their details.", code: "CLIENT_HAS_UPCOMING_BOOKINGS" },
    };
  }
  if (message.includes("INVALID_STATUS_TRANSITION")) {
    return {
      status: 409,
      body: { error: "This booking has already been updated. Refresh to see the latest.", code: "INVALID_STATUS_TRANSITION" },
    };
  }
  if (message.includes("REFUND_EXCEEDS_PAID")) {
    return {
      status: 409,
      body: { error: "Refund exceeds the remaining paid balance.", code: "REFUND_EXCEEDS_PAID" },
    };
  }
  return { status: 500, body: { error: "Something went wrong. Please try again.", code: "INTERNAL_ERROR" } };
}
