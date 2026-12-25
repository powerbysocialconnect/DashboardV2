export type BookingStatus =
  | "held"
  | "pending_approval"
  | "confirmed"
  | "arrived"
  | "completed"
  | "no_show"
  | "cancelled"
  | "expired";

export type BookingPaymentStatus =
  | "none"
  | "unpaid"
  | "paid"
  | "partially_refunded"
  | "refunded"
  | "late_payment_refunded";

export type BookingSource = "online" | "phone" | "walk_in";
export type BookingDepositType = "none" | "fixed" | "percent" | "full";
export type BookingApprovalMode = "instant" | "manual";
export type BookingPriceType = "fixed" | "from" | "free";
export type BookingDayReason = "available" | "full" | "closed";

export interface BookingSettings {
  store_id: string;
  enabled: boolean;
  timezone: string;
  currency: string;
  min_notice_mins: number;
  max_advance_days: number;
  slot_step_mins: number;
  approval_mode: BookingApprovalMode;
  approval_expiry_hours: number;
  cancel_cutoff_hours: number;
  reschedule_cutoff_hours: number;
  deposit_type: BookingDepositType;
  deposit_value: number;
  hold_duration_mins: number;
  reminder_hours_before: number | null;
  policy_text: string;
  booking_page_intro: string;
}

export interface BookingBusinessHour {
  id?: string;
  store_id?: string;
  day_of_week: number; // 0 = Sun .. 6 = Sat
  is_closed: boolean;
  open_minute: number | null;
  close_minute: number | null;
}

export interface BookingBusinessClosure {
  id?: string;
  store_id?: string;
  closure_date: string; // YYYY-MM-DD
  reason: string;
}

export interface BookingServiceCategory {
  id: string;
  store_id: string;
  name: string;
  sort_order: number;
}

export interface BookingServiceAddon {
  id: string;
  store_id: string;
  service_id: string;
  name: string;
  extra_duration_mins: number;
  extra_price_minor: number;
  is_active: boolean;
  sort_order: number;
}

export interface BookingService {
  id: string;
  store_id: string;
  category_id: string | null;
  name: string;
  description: string;
  image_url: string | null;
  duration_mins: number;
  price_type: BookingPriceType;
  price_minor: number;
  buffer_before_mins: number;
  buffer_after_mins: number;
  is_active: boolean;
  sort_order: number;
  addons?: BookingServiceAddon[];
}

export interface BookingStaff {
  id: string;
  store_id: string;
  name: string;
  role: string;
  bio: string;
  avatar_url: string | null;
  email: string | null;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface BookingStaffService {
  store_id: string;
  staff_id: string;
  service_id: string;
  price_minor_override: number | null;
  duration_mins_override: number | null;
}

export interface BookingStaffHour {
  id?: string;
  store_id?: string;
  staff_id: string;
  day_of_week: number;
  start_minute: number;
  end_minute: number;
}

export interface BookingStaffOverride {
  id?: string;
  store_id?: string;
  staff_id: string;
  override_date: string; // YYYY-MM-DD
  kind: "day_off" | "extra_hours";
  start_minute: number | null;
  end_minute: number | null;
  note: string;
}

export interface BookingTimeBlock {
  id: string;
  store_id: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  title: string;
  created_by: string | null;
}

export interface BookingClient {
  id: string;
  store_id: string;
  email: string | null;
  name: string;
  phone: string;
  private_notes: string;
  user_id: string | null;
  anonymised_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingAddonSnapshot {
  id: string;
  name: string;
  extra_duration_mins: number;
  extra_price_minor: number;
}

export interface BookingPolicySnapshot {
  cancel_cutoff_hours: number;
  reschedule_cutoff_hours: number;
  deposit_type: BookingDepositType;
  deposit_value: number;
  policy_text: string;
}

export interface BookingRecord {
  id: string;
  store_id: string;
  reference: string;
  client_id: string | null;
  staff_id: string;
  service_id: string | null;
  requested_any_staff: boolean;
  source: BookingSource;
  original_starts_at: string;
  starts_at: string;
  ends_at: string;
  buffer_before_mins: number;
  buffer_after_mins: number;
  timezone_snapshot: string;
  ics_sequence: number;
  service_name_snapshot: string;
  service_price_type_snapshot: BookingPriceType;
  service_price_minor_snapshot: number;
  service_duration_mins_snapshot: number;
  addons_snapshot: BookingAddonSnapshot[];
  staff_name_snapshot: string;
  client_name_snapshot: string;
  client_email_snapshot: string | null;
  client_phone_snapshot: string;
  policy_snapshot: BookingPolicySnapshot;
  currency: string;
  total_price_minor: number;
  deposit_amount_minor: number;
  paid_amount_minor: number;
  refunded_amount_minor: number;
  status: BookingStatus;
  payment_status: BookingPaymentStatus;
  hold_expires_at: string | null;
  approval_expires_at: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  cancelled_by: "client" | "owner" | "system" | null;
  cancellation_reason: string;
  client_notes: string;
  private_notes: string;
  manage_token_version: number;
  manage_token_hash: string | null;
  manage_token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingRefundRecord {
  id: string;
  store_id: string;
  booking_id: string;
  amount_minor: number;
  kind:
    | "client_cancel"
    | "owner_cancel"
    | "owner_decline"
    | "approval_expired"
    | "late_payment_auto"
    | "duplicate_payment_auto"
    | "owner_manual";
  reason: string;
  status: "pending" | "succeeded" | "failed";
  retryable: boolean;
  payment_intent_id?: string | null;
  stripe_refund_id: string | null;
  attempts: number;
  last_error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingEventRecord {
  id: string;
  store_id: string;
  booking_id: string;
  event_type: string;
  actor_type: "visitor" | "owner" | "system" | "stripe";
  actor_id: string | null;
  from_status: string | null;
  to_status: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
