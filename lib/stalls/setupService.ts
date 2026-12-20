/**
 * Paid Stall Setup Service: pure access rules, date helpers, and history formatting.
 * No Next.js or Supabase imports so every rule can be unit-tested directly.
 */

export const STALL_SETUP_ACCESS_DAYS = 14;
export const STALL_SETUP_FOUNDER_OVERRIDE_HOURS = 24;
export const STALL_SETUP_MAX_ITEMS_PER_REQUEST = 20;
export const STALL_SETUP_METADATA_TYPE = "stall_setup_service";
export const STALL_SETUP_NOTES_MAX = 2000;
export const STALL_SETUP_NOT_BOOKED_ERROR = "This stall hasn't booked setup.";
export const STALL_SETUP_STYLING_LOCKED_ERROR =
  "Theme and styling are locked on the Stall setup package. Upgrade to Stall setup and styling to change colours, fonts, banner, buttons, or theme sections.";
export const STALL_SETUP_ITEM_CAP_ERROR =
  "This stall setup request has reached its 20-item limit.";

export type StallSetupRequestStatus = "paid" | "in_progress" | "done" | "closed";
export type StallSetupPackage = "items" | "styled";

export function normalizeStallSetupPackage(raw: unknown): StallSetupPackage | null {
  if (raw === "items" || raw === "styled") return raw;
  return null;
}

export function stallSetupPackageLabel(pkg: StallSetupPackage | null | undefined): string {
  return pkg === "styled" ? "Stall setup and styling" : "Stall setup";
}

export function stallSetupPackageShortLabel(pkg: StallSetupPackage | null | undefined): string {
  return pkg === "styled" ? "Setup + styling" : "Items only";
}

/** True when an active setup request allows theme, colour, font, banner, button, and section styling edits. */
export function doesSetupRequestAllowStyling(
  req: { package?: StallSetupPackage | null; is_founder_override?: boolean } | null | undefined
): boolean {
  if (!req) return false;
  if (req.is_founder_override) return true;
  return req.package === "styled";
}

/** True when a paid setup request has reached its per-request admin item cap (20 items). */
export function hasReachedSetupItemCap(
  req: { items_added_by_admin?: number | null; is_founder_override?: boolean } | null | undefined
): boolean {
  if (!req) return false;
  if (req.is_founder_override) return false;
  return Number(req.items_added_by_admin ?? 0) >= STALL_SETUP_MAX_ITEMS_PER_REQUEST;
}

export interface StallSetupRequestRow {
  id: string;
  store_id: string;
  owner_id: string;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  amount_minor: number | null;
  currency: string;
  package: StallSetupPackage;
  items_added_by_admin: number;
  notes: string | null;
  status: StallSetupRequestStatus;
  paid_at: string;
  access_until: string;
  started_at: string | null;
  completed_at: string | null;
  completed_by: string | null;
  closed_at: string | null;
  closed_by: string | null;
  is_founder_override: boolean;
  override_reason: string | null;
  override_by: string | null;
  created_at: string;
  updated_at: string;
}

export type StallSetupRequestLike = Pick<
  StallSetupRequestRow,
  "id" | "status" | "access_until" | "is_founder_override"
> & {
  override_by?: string | null;
  package?: StallSetupPackage | null;
  items_added_by_admin?: number | null;
};

export interface StallSetupActorContext {
  userId?: string | null;
  isFounder?: boolean;
}

/** True when a setup request is paid or in progress and still within its access window.
 * When `actor` is provided, founder-override rows only match the founder who created them.
 */
export function isActiveStallSetupRequest(
  req: StallSetupRequestLike | null | undefined,
  now: Date = new Date(),
  actor?: StallSetupActorContext
): boolean {
  if (!req) return false;
  if (req.status !== "paid" && req.status !== "in_progress") return false;
  const until = new Date(req.access_until).getTime();
  if (Number.isNaN(until)) return false;
  if (until <= now.getTime()) return false;
  if (req.is_founder_override && actor !== undefined) {
    if (!actor.isFounder || !actor.userId || !req.override_by || req.override_by !== actor.userId) {
      return false;
    }
  }
  return true;
}

/** Picks the active setup request (if any) from a stall's setup requests. */
export function findActiveStallSetupRequest<T extends StallSetupRequestLike>(
  requests: readonly T[] | null | undefined,
  now: Date = new Date(),
  actor?: StallSetupActorContext
): T | null {
  if (!requests || requests.length === 0) return null;
  for (const req of requests) {
    if (isActiveStallSetupRequest(req, now, actor)) return req;
  }
  return null;
}

/** Whole days remaining (rounded up, minimum 0) for display in owner and admin views. */
export function daysLeftOnSetupRequest(
  req: Pick<StallSetupRequestRow, "status" | "access_until"> | null | undefined,
  now: Date = new Date()
): number {
  if (!req || (req.status !== "paid" && req.status !== "in_progress")) return 0;
  const diffMs = new Date(req.access_until).getTime() - now.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export function computeAccessUntil(paidAt: Date, days: number = STALL_SETUP_ACCESS_DAYS): string {
  return new Date(paidAt.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function computeFounderOverrideUntil(
  startedAt: Date,
  hours: number = STALL_SETUP_FOUNDER_OVERRIDE_HOURS
): string {
  return new Date(startedAt.getTime() + hours * 60 * 60 * 1000).toISOString();
}

export function sanitizeSetupNotes(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, STALL_SETUP_NOTES_MAX);
}

export function sanitizeOverrideReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u001f<>]/g, "").trim();
  if (cleaned.length < 5) return null;
  return cleaned.slice(0, 300);
}

/**
 * Founder override check. Fails closed unless STALL_FOUNDER_EMAILS or
 * STALL_FOUNDER_USER_IDS is explicitly configured and matches an admin user.
 */
export function isFounderForStallOverride(
  profile: { id?: string | null; email?: string | null; is_admin?: boolean | null } | null | undefined,
  env: { emails?: string | null; userIds?: string | null } = {
    emails: process.env.STALL_FOUNDER_EMAILS,
    userIds: process.env.STALL_FOUNDER_USER_IDS,
  }
): boolean {
  if (!profile?.is_admin) return false;

  const allowedIds = (env.userIds ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (profile.id && allowedIds.includes(profile.id.trim().toLowerCase())) {
    return true;
  }

  const allowedEmails = (env.emails ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (profile.email && allowedEmails.includes(profile.email.trim().toLowerCase())) {
    return true;
  }

  return false;
}

export type StallAdminAccessDecision =
  | {
      allowed: true;
      reason: "not_a_stall" | "owner" | "active_request" | "founder_override" | "founder_override_start";
      request?: StallSetupRequestLike;
    }
  | {
      allowed: false;
      status: 400 | 403;
      error: string;
      code?: "FORBIDDEN" | "STALL_SETUP_REQUIRED" | "OVERRIDE_REASON_REQUIRED";
    };

/**
 * Decides whether a user may enter admin edit or perform an admin-edit save on a stall.
 */
export function decideStallAdminEditAccess(input: {
  isStall: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  actorUserId?: string | null;
  isFounder?: boolean;
  requests: readonly StallSetupRequestLike[] | null | undefined;
  now?: Date;
  founderOverride?: {
    requested: boolean;
    isFounder: boolean;
    reason?: unknown;
  };
}): StallAdminAccessDecision {
  if (!input.isStall) {
    return { allowed: true, reason: "not_a_stall" };
  }
  if (input.isOwner) {
    return { allowed: true, reason: "owner" };
  }
  if (!input.isAdmin) {
    return { allowed: false, status: 403, error: "Forbidden", code: "FORBIDDEN" };
  }

  const isFounder = Boolean(input.isFounder ?? input.founderOverride?.isFounder);
  const active = findActiveStallSetupRequest(input.requests, input.now ?? new Date(), {
    userId: input.actorUserId ?? null,
    isFounder,
  });
  if (active) {
    return {
      allowed: true,
      reason: active.is_founder_override ? "founder_override" : "active_request",
      request: active,
    };
  }

  if (input.founderOverride?.requested) {
    if (!input.founderOverride.isFounder) {
      return {
        allowed: false,
        status: 403,
        error: STALL_SETUP_NOT_BOOKED_ERROR,
        code: "STALL_SETUP_REQUIRED",
      };
    }
    const cleanReason = sanitizeOverrideReason(input.founderOverride.reason);
    if (!cleanReason) {
      return {
        allowed: false,
        status: 400,
        error: "Enter a short reason (at least 5 characters) for the founder override.",
        code: "OVERRIDE_REASON_REQUIRED",
      };
    }
    return { allowed: true, reason: "founder_override_start" };
  }

  return {
    allowed: false,
    status: 403,
    error: STALL_SETUP_NOT_BOOKED_ERROR,
    code: "STALL_SETUP_REQUIRED",
  };
}

export interface StallOwnerHistoryItem {
  id: string;
  actionType: string;
  summary: string;
  createdAt: string;
}

/** Formats a store_admin_actions row into a plain owner-facing "Changed by PixeoCommerce" line. */
export function formatStallHistoryLine(row: {
  id: string;
  action_type: string;
  action_details?: Record<string, unknown> | null;
  created_at: string;
}): StallOwnerHistoryItem {
  const details = row.action_details ?? {};
  const what = typeof details.what === "string" && details.what.trim() ? details.what.trim() : null;
  const fallback =
    row.action_type === "stall_setup_done"
      ? "Marked stall setup as done"
      : row.action_type === "admin_edit_started"
      ? "Started working on your stall"
      : row.action_type === "admin_edit_ended"
      ? "Finished editing session"
      : row.action_type === "founder_override_edit_started"
      ? "Support edit started"
      : "Updated your stall";
  return {
    id: row.id,
    actionType: row.action_type,
    summary: `Changed by PixeoCommerce: ${what ?? fallback}`,
    createdAt: row.created_at,
  };
}
