/**
 * PixeoCommerce Stalls — Co-Owners, Team Invites, Audit & Email Alerts (Phase 3)
 *
 * Zero trust of client-sent user_id, stall_id, or roles.
 * Active membership is verified from the database on every request.
 */
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendResendEmail } from "@/lib/email/resend";
import { storeWording } from "./siteWords";

export const INVITE_EXPIRY_DAYS = 7;

export type StallActorRole = "owner" | "co_owner" | "admin";

export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeInviteEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned.length < 5 || cleaned.length > 254 || !EMAIL_RE.test(cleaned)) return null;
  return cleaned;
}

/** Checks whether `userId` is an active co-owner of `storeId` right now. */
export async function isActiveStallCoOwner(
  admin: SupabaseClient,
  storeId: string,
  userId: string
): Promise<boolean> {
  const { data, error } = await admin
    .from("stall_members")
    .select("id")
    .eq("store_id", storeId)
    .eq("user_id", userId)
    .eq("role", "co_owner")
    .eq("status", "active")
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

/** Loads email addresses of all active co-owners for a stall (used for buyer message & offer alerts). */
export async function loadActiveCoOwnerEmails(
  admin: SupabaseClient,
  storeId: string
): Promise<string[]> {
  const { data: members, error } = await admin
    .from("stall_members")
    .select("user_id")
    .eq("store_id", storeId)
    .eq("role", "co_owner")
    .eq("status", "active");
  if (error || !members?.length) return [];

  const emails: string[] = [];
  for (const m of members as Array<{ user_id: string }>) {
    try {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      const email = data.user?.email?.trim().toLowerCase();
      if (email) emails.push(email);
    } catch {
      // Skip individual lookup failures; never block other alerts.
    }
  }
  return [...new Set(emails)];
}

/** Writes one audit entry to `stall_audit_log`. Never throws so logging never blocks a save. */
export async function recordStallAudit(
  admin: SupabaseClient,
  input: {
    storeId: string;
    actorUserId: string | null;
    actorEmail?: string | null;
    actorRole: StallActorRole;
    area: string;
    entityId?: string | null;
    summary: string;
  }
): Promise<void> {
  try {
    await admin.from("stall_audit_log").insert({
      store_id: input.storeId,
      actor_user_id: input.actorUserId,
      actor_email: input.actorEmail ?? null,
      actor_role: input.actorRole,
      area: input.area.slice(0, 80),
      entity_id: input.entityId ?? null,
      summary: input.summary.slice(0, 240),
    });
  } catch (err) {
    console.warn("[stall-audit] insert failed:", err instanceof Error ? err.message : "unknown");
  }
}

function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
}

function fromAddress(): string {
  const addr = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
  return `"PixeoCommerce Stalls" <${addr}>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function safeSend(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
}): Promise<void> {
  try {
    await sendResendEmail({
      from: fromAddress(),
      ...params,
    });
  } catch (err) {
    console.error("[stall-team-email] failed:", err instanceof Error ? err.message : "unknown");
  }
}

/** safeSend, saying "store" in our own lines for a stall that is a store now. */
function sendWorded(upgraded: boolean | undefined, keep: (string | null)[]): typeof safeSend {
  if (!upgraded) return safeSend;
  return (mail) =>
    safeSend({
      ...mail,
      subject: storeWording(mail.subject, keep),
      text: mail.text && storeWording(mail.text, keep),
      html: mail.html && storeWording(mail.html, keep),
    });
}

/** Emails BOTH the invited person (with the one-time accept link) and the stall owner. */
export async function sendStallInviteEmails(input: {
  inviteId: string;
  stallName: string;
  inviteeEmail: string;
  ownerEmail: string | null;
  rawToken: string;
  /** The stall is a store now, so our own lines say "store". */
  upgraded?: boolean;
}): Promise<void> {
  const send = sendWorded(input.upgraded, [input.stallName, input.inviteeEmail]);
  const acceptUrl = `${appBaseUrl()}/stalls/invite?token=${encodeURIComponent(input.rawToken)}`;
  const safeName = escapeHtml(input.stallName);
  const safeUrl = escapeHtml(acceptUrl);

  await send({
    to: input.inviteeEmail,
    subject: `You're invited to co-run ${input.stallName}`,
    text: `You have been invited to join ${input.stallName} as a co-owner on PixeoCommerce Stalls.\n\nAccept your invite within 7 days (sign in or sign up with ${input.inviteeEmail}):\n${acceptUrl}\n\nIf you weren't expecting this, you can ignore this email.`,
    html: `<p>You have been invited to join <strong>${safeName}</strong> as a co-owner on PixeoCommerce Stalls.</p><p><a href="${safeUrl}">Accept your invite</a> (valid for 7 days; sign in or sign up with ${escapeHtml(input.inviteeEmail)}).</p><p>If you weren't expecting this, you can ignore this email.</p>`,
    idempotencyKey: `stall-invite-sent-invitee-${input.inviteId}`,
  });

  if (input.ownerEmail && input.ownerEmail.toLowerCase() !== input.inviteeEmail.toLowerCase()) {
    await send({
      to: input.ownerEmail,
      subject: `Co-owner invite sent for ${input.stallName}`,
      text: `You invited ${input.inviteeEmail} to co-run ${input.stallName}. The link expires in 7 days and you can cancel it any time from your stall's Team page.`,
      html: `<p>You invited <strong>${escapeHtml(input.inviteeEmail)}</strong> to co-run <strong>${safeName}</strong>.</p><p>The link expires in 7 days and you can cancel it any time from your stall's Team page.</p>`,
      idempotencyKey: `stall-invite-sent-owner-${input.inviteId}`,
    });
  }
}

/** Emails BOTH the stall owner and the co-owner when an invite is accepted. */
export async function sendStallInviteAcceptedEmails(input: {
  inviteId: string;
  stallName: string;
  coOwnerEmail: string;
  ownerEmail: string | null;
  upgraded?: boolean;
}): Promise<void> {
  const send = sendWorded(input.upgraded, [input.stallName, input.coOwnerEmail]);
  const safeName = escapeHtml(input.stallName);
  const dashboardUrl = `${appBaseUrl()}/dashboard/stall`;

  await send({
    to: input.coOwnerEmail,
    subject: `You're now a co-owner of ${input.stallName}`,
    text: `You have joined ${input.stallName} as a co-owner. Open your stall dashboard to manage items, orders, messages, and styling: ${dashboardUrl}`,
    html: `<p>You have joined <strong>${safeName}</strong> as a co-owner.</p><p><a href="${escapeHtml(dashboardUrl)}">Open stall dashboard</a></p>`,
    idempotencyKey: `stall-invite-accepted-member-${input.inviteId}`,
  });

  if (input.ownerEmail && input.ownerEmail.toLowerCase() !== input.coOwnerEmail.toLowerCase()) {
    await send({
      to: input.ownerEmail,
      subject: `${input.coOwnerEmail} joined ${input.stallName}`,
      text: `${input.coOwnerEmail} accepted your invite and is now a co-owner of ${input.stallName}.`,
      html: `<p><strong>${escapeHtml(input.coOwnerEmail)}</strong> accepted your invite and is now a co-owner of <strong>${safeName}</strong>.</p>`,
      idempotencyKey: `stall-invite-accepted-owner-${input.inviteId}`,
    });
  }
}

/** Emails BOTH the stall owner and the co-owner when access is removed or a co-owner leaves. */
export async function sendStallMemberRemovedEmails(input: {
  eventId: string;
  stallName: string;
  coOwnerEmail: string | null;
  ownerEmail: string | null;
  leftBySelf: boolean;
  upgraded?: boolean;
}): Promise<void> {
  const send = sendWorded(input.upgraded, [input.stallName, input.coOwnerEmail]);
  const safeName = escapeHtml(input.stallName);
  if (input.coOwnerEmail) {
    const subj = input.leftBySelf
      ? `You left ${input.stallName}`
      : `Your co-owner access to ${input.stallName} was removed`;
    const body = input.leftBySelf
      ? `You have left ${input.stallName} and no longer have co-owner access.`
      : `The stall owner removed your co-owner access to ${input.stallName}.`;
    await send({
      to: input.coOwnerEmail,
      subject: subj,
      text: body,
      html: `<p>${escapeHtml(body)}</p>`,
      idempotencyKey: `stall-member-removed-member-${input.eventId}`,
    });
  }

  if (
    input.ownerEmail &&
    (!input.coOwnerEmail || input.ownerEmail.toLowerCase() !== input.coOwnerEmail.toLowerCase())
  ) {
    const who = input.coOwnerEmail ?? "A co-owner";
    const subj = input.leftBySelf
      ? `${who} left ${input.stallName}`
      : `Removed ${who} from ${input.stallName}`;
    const body = input.leftBySelf
      ? `${who} left ${input.stallName} and no longer has co-owner access.`
      : `You removed ${who} from ${input.stallName}.`;
    await send({
      to: input.ownerEmail,
      subject: subj,
      text: body,
      html: `<p>${escapeHtml(body)}</p><p>Manage your team any time in ${safeName} settings.</p>`,
      idempotencyKey: `stall-member-removed-owner-${input.eventId}`,
    });
  }
}
