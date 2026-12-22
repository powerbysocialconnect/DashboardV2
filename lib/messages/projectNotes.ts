import type { SupabaseClient } from "@supabase/supabase-js";

export type PlanKey =
  | "lead"
  | "launch"
  | "starter"
  | "premium"
  | "maintenance"
  | "pro"
  | "custom";

export interface MessagePlanLimit {
  messages: number | null;
  attachments: number | null;
  replyTime: string;
}

export const PLAN_MESSAGE_LIMITS: Record<PlanKey, MessagePlanLimit> = {
  lead: { messages: 10, attachments: 3, replyTime: "2 business days" },
  launch: { messages: 10, attachments: 3, replyTime: "2 business days" },
  starter: { messages: 30, attachments: 10, replyTime: "1–2 business days" },
  premium: { messages: 100, attachments: 30, replyTime: "1 business day" },
  maintenance: { messages: null, attachments: null, replyTime: "Priority, same day" },
  pro: { messages: null, attachments: null, replyTime: "Priority, same day" },
  custom: { messages: null, attachments: null, replyTime: "Priority, same day" },
};

export const URGENT_MONTHLY_LIMIT = 3;

export function normalizeMessagePlanKey(planName?: string | null): PlanKey {
  if (!planName) return "lead";
  const normalized = planName.trim().toLowerCase();
  if (normalized in PLAN_MESSAGE_LIMITS) return normalized as PlanKey;
  if (normalized === "maintain-store") return "maintenance";
  // Website bundles include everything in Pro Website.
  if (/\bwebsite\b.*\bblog\b/.test(normalized)) return "pro";
  if (normalized.includes("launch")) return "launch";
  if (normalized.includes("starter")) return "starter";
  if (normalized.includes("premium")) return "premium";
  if (normalized.includes("maintenance")) return "maintenance";
  if (normalized === "pro" || /\bpro\b/.test(normalized)) return "pro";
  if (normalized.includes("custom")) return "custom";
  return "starter";
}

export function getMessageLimitsForPlan(planName?: string | null): {
  planKey: PlanKey;
} & MessagePlanLimit {
  const planKey = normalizeMessagePlanKey(planName);
  return { planKey, ...PLAN_MESSAGE_LIMITS[planKey] };
}

function londonMidnightUtc(year: number, monthIndex0: number): Date {
  // Guess midnight UTC, then check what hour it is in Europe/London and shift.
  const guess = new Date(Date.UTC(year, monthIndex0, 1, 0, 0, 0));
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(guess);
  const londonHour = Number(parts.find((p) => p.type === "hour")?.value || "0");
  // If UTC 00:00 is 01:00 in London (BST), London 00:00 is 1 hour earlier.
  const offsetHours = londonHour === 23 ? -1 : londonHour;
  return new Date(guess.getTime() - offsetHours * 3600_000);
}

export function getLondonMonthWindow(now: Date = new Date()): {
  monthStartIso: string;
  resetsAt: string;
  resetsLabel: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value || now.getUTCFullYear());
  const month1 = Number(parts.find((p) => p.type === "month")?.value || now.getUTCMonth() + 1);

  const start = londonMidnightUtc(year, month1 - 1);
  const nextYear = month1 === 12 ? year + 1 : year;
  const nextMonth0 = month1 === 12 ? 0 : month1;
  const nextStart = londonMidnightUtc(nextYear, nextMonth0);

  const resetsLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
  }).format(nextStart);

  return {
    monthStartIso: start.toISOString(),
    resetsAt: nextStart.toISOString(),
    resetsLabel,
  };
}

export class MessageValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "MessageValidationError";
    this.status = status;
  }
}

export function isAllowedAttachmentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("..")) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    const expectedBase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (expectedBase) {
      const base = new URL(expectedBase);
      if (parsed.origin !== base.origin) return false;
    } else if (
      !parsed.hostname.endsWith(".supabase.co") &&
      parsed.hostname !== "supabase.co"
    ) {
      return false;
    }
    return parsed.pathname.startsWith("/storage/v1/object/public/store-images/");
  } catch {
    return false;
  }
}

export class MessageLimitError extends Error {
  status: number;
  code: "message_limit" | "attachment_limit" | "urgent_limit";
  used: number;
  limit: number;
  resetsAt: string;
  upgradeUrl: string;

  constructor(opts: {
    code: "message_limit" | "attachment_limit" | "urgent_limit";
    message: string;
    used: number;
    limit: number;
    resetsAt: string;
    upgradeUrl?: string;
    status?: number;
  }) {
    super(opts.message);
    this.name = "MessageLimitError";
    this.code = opts.code;
    this.used = opts.used;
    this.limit = opts.limit;
    this.resetsAt = opts.resetsAt;
    this.upgradeUrl = opts.upgradeUrl ?? "/dashboard/billing";
    this.status = opts.status ?? 402;
  }

  toJSON() {
    return {
      error: this.message,
      code: this.code,
      used: this.used,
      limit: this.limit,
      resetsAt: this.resetsAt,
      upgradeUrl: this.upgradeUrl,
    };
  }
}

export interface ThreadTarget {
  storeId?: string | null;
  visionFormId?: string | null;
}

export interface ProjectNoteRow {
  id: string;
  store_id?: string | null;
  vision_form_id?: string | null;
  sender_role: "admin" | "customer";
  sender_id: string | null;
  message: string;
  is_read: boolean;
  is_urgent?: boolean;
  attachment_url?: string | null;
  created_at: string;
}

export interface ThreadUsageSummary {
  planKey: PlanKey;
  used: number;
  limit: number | null;
  remaining: number | null;
  attachmentsUsed: number;
  attachmentLimit: number | null;
  urgentUsed: number;
  urgentLimit: number;
  resetsAt: string;
  resetsLabel: string;
  replyTime: string;
  nearLimit: boolean;
  atLimit: boolean;
}

export async function assertThreadAccess(
  admin: SupabaseClient,
  userId: string,
  isAdmin: boolean,
  target: ThreadTarget
): Promise<{ allowed: boolean; status: number; error?: string }> {
  if (isAdmin) return { allowed: true, status: 200 };
  if (!target.storeId && !target.visionFormId) {
    return { allowed: false, status: 400, error: "Missing storeId or visionFormId" };
  }

  if (target.storeId) {
    const { data: store, error } = await admin
      .from("stores")
      .select("id, owner_id")
      .eq("id", target.storeId)
      .maybeSingle();
    if (error || !store) {
      return { allowed: false, status: 404, error: "Store not found" };
    }
    if (store.owner_id !== userId) {
      return { allowed: false, status: 403, error: "Forbidden" };
    }
  }

  if (target.visionFormId) {
    const { data: vf, error } = await admin
      .from("vision_forms")
      .select("id, user_id")
      .eq("id", target.visionFormId)
      .maybeSingle();
    if (error || !vf) {
      return { allowed: false, status: 404, error: "Vision form not found" };
    }
    if (vf.user_id !== userId) {
      return { allowed: false, status: 403, error: "Forbidden" };
    }
  }

  return { allowed: true, status: 200 };
}

/**
 * The vision form whose messages belong in this store's thread, or null for the store's own messages only.
 * A subdomain can pass to another owner and the form keeps the old name, so a form counts only when it
 * belongs to the store's owner. `requestedFormId` is held to the same rule.
 */
export async function findStoreFormId(
  admin: SupabaseClient,
  store: { subdomain?: string | null; owner_id?: string | null } | null,
  requestedFormId?: string | null
): Promise<string | null> {
  if (!store?.owner_id) return null;
  const matches: Array<[string, string]> = [];
  if (requestedFormId) matches.push(["id", requestedFormId]);
  if (store.subdomain) matches.push(["subdomain", store.subdomain]);
  for (const [column, value] of matches) {
    const { data } = await admin
      .from("vision_forms")
      .select("id")
      .eq(column, value)
      .eq("user_id", store.owner_id)
      .limit(1)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  return null;
}

function applyThreadFilter(base: any, target: ThreadTarget) {
  // Stall buyer chats share this table but are never part of the PixeoCommerce team thread.
  const query = base.is("stall_thread_id", null);
  if (target.storeId && target.visionFormId) {
    // A note that names a store belongs to that store only: an owner's second
    // site can share the same vision form.
    return query.or(
      `store_id.eq.${target.storeId},and(store_id.is.null,vision_form_id.eq.${target.visionFormId})`
    );
  }
  if (target.storeId) {
    return query.eq("store_id", target.storeId);
  }
  if (target.visionFormId) {
    return query.eq("vision_form_id", target.visionFormId);
  }
  return query;
}

export async function listThread(
  admin: SupabaseClient,
  target: ThreadTarget
): Promise<ProjectNoteRow[]> {
  if (!target.storeId && !target.visionFormId) return [];
  let query = admin
    .from("project_notes")
    .select("*")
    .order("created_at", { ascending: true });
  query = applyThreadFilter(query, target);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as ProjectNoteRow[];
}

export async function getThreadUsage(
  admin: SupabaseClient,
  opts: ThreadTarget & { planName?: string | null; now?: Date }
): Promise<ThreadUsageSummary> {
  const { planKey, messages: limit, attachments: attachmentLimit, replyTime } =
    getMessageLimitsForPlan(opts.planName);
  const { monthStartIso, resetsAt, resetsLabel } = getLondonMonthWindow(opts.now);

  let rows: ProjectNoteRow[] = [];
  if (opts.storeId || opts.visionFormId) {
    let query = admin
      .from("project_notes")
      .select("id, sender_role, message, is_urgent, attachment_url, created_at")
      .eq("sender_role", "customer")
      .gte("created_at", monthStartIso);
    query = applyThreadFilter(query, opts);
    const { data, error } = await query;
    if (error) throw error;
    rows = (data || []) as ProjectNoteRow[];
  }

  const used = rows.length;
  const attachmentsUsed = rows.filter(
    (r) => Boolean(r.attachment_url) || /\[Attachment:\s*https?:\/\//i.test(r.message || "")
  ).length;
  const urgentUsed = rows.filter(
    (r) => Boolean(r.is_urgent) || (r.message || "").startsWith("[URGENT]")
  ).length;

  const remaining = limit === null ? null : Math.max(0, limit - used);
  const atLimit = limit !== null && used >= limit;
  const nearLimit = limit !== null && !atLimit && used >= Math.ceil(limit * 0.8);

  return {
    planKey,
    used,
    limit,
    remaining,
    attachmentsUsed,
    attachmentLimit,
    urgentUsed,
    urgentLimit: URGENT_MONTHLY_LIMIT,
    resetsAt,
    resetsLabel,
    replyTime,
    nearLimit,
    atLimit,
  };
}

export async function postMessage(
  admin: SupabaseClient,
  opts: ThreadTarget & {
    senderId: string;
    senderRole: "admin" | "customer";
    message: string;
    attachmentUrl?: string | null;
    isUrgent?: boolean;
    planName?: string | null;
    now?: Date;
  }
): Promise<{ note: ProjectNoteRow; usage: ThreadUsageSummary }> {
  const trimmed = opts.message.trim();
  const attachmentUrl = opts.attachmentUrl?.trim() || null;
  if (attachmentUrl && !isAllowedAttachmentUrl(attachmentUrl)) {
    throw new MessageValidationError(
      "Attachment URL must be a valid store-images public URL."
    );
  }
  if (!trimmed && !attachmentUrl) {
    throw new MessageValidationError("Message cannot be empty");
  }

  const isUrgent = Boolean(opts.isUrgent);

  if (opts.senderRole === "customer") {
    const usage = await getThreadUsage(admin, {
      storeId: opts.storeId,
      visionFormId: opts.visionFormId,
      planName: opts.planName,
      now: opts.now,
    });

    if (isUrgent) {
      if (usage.urgentUsed >= URGENT_MONTHLY_LIMIT) {
        throw new MessageLimitError({
          code: "urgent_limit",
          message: `You have used all ${URGENT_MONTHLY_LIMIT} urgent bypass messages this month. Please email support@pixeocommerce.com for emergencies.`,
          used: usage.urgentUsed,
          limit: URGENT_MONTHLY_LIMIT,
          resetsAt: usage.resetsAt,
          status: 429,
        });
      }
    } else if (usage.limit !== null && usage.used >= usage.limit) {
      throw new MessageLimitError({
        code: "message_limit",
        message: "Monthly message limit reached for your current plan.",
        used: usage.used,
        limit: usage.limit,
        resetsAt: usage.resetsAt,
        status: 402,
      });
    }

    if (
      attachmentUrl &&
      usage.attachmentLimit !== null &&
      usage.attachmentsUsed >= usage.attachmentLimit
    ) {
      throw new MessageLimitError({
        code: "attachment_limit",
        message: "Monthly attachment limit reached for your current plan.",
        used: usage.attachmentsUsed,
        limit: usage.attachmentLimit,
        resetsAt: usage.resetsAt,
        status: 402,
      });
    }
  }

  const storedMessage =
    isUrgent && !trimmed.startsWith("[URGENT]")
      ? `[URGENT] ${trimmed}`
      : trimmed || "[Attachment]";

  const insertRow: Record<string, unknown> = {
    sender_role: opts.senderRole,
    sender_id: opts.senderId,
    message: attachmentUrl ? `${storedMessage}\n[Attachment: ${attachmentUrl}]` : storedMessage,
    is_read: false,
    is_urgent: isUrgent,
    attachment_url: attachmentUrl,
  };
  if (opts.storeId) insertRow.store_id = opts.storeId;
  if (opts.visionFormId) insertRow.vision_form_id = opts.visionFormId;

  const { data, error } = await admin
    .from("project_notes")
    .insert(insertRow)
    .select("*")
    .single();

  if (error) throw error;

  const usage = await getThreadUsage(admin, {
    storeId: opts.storeId,
    visionFormId: opts.visionFormId,
    planName: opts.planName,
    now: opts.now,
  });

  return { note: data as ProjectNoteRow, usage };
}

export async function markRead(
  admin: SupabaseClient,
  opts: ThreadTarget & {
    noteId?: string;
    readerRole: "admin" | "customer";
  }
): Promise<void> {
  const targetSenderRole = opts.readerRole === "admin" ? "customer" : "admin";

  if (opts.noteId) {
    const { error } = await admin
      .from("project_notes")
      .update({ is_read: true })
      .eq("id", opts.noteId)
      .eq("sender_role", targetSenderRole);
    if (error) throw error;
    return;
  }

  if (!opts.storeId && !opts.visionFormId) return;
  let query = admin
    .from("project_notes")
    .update({ is_read: true })
    .eq("sender_role", targetSenderRole)
    .eq("is_read", false);
  query = applyThreadFilter(query, opts);
  const { error } = await query;
  if (error) throw error;
}
