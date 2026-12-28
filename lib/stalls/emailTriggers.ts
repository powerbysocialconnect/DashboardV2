import type { SupabaseClient } from "@supabase/supabase-js";
import {
  renderDisputeNotice,
  renderPayoutReleased,
  renderStallPlanChanged,
  renderStallWelcome,
  type DisputeStatus,
  type StallPlanEvent,
} from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import { storeWording } from "./siteWords";

function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
}

function firstNameOf(fullName?: string | null): string | null {
  const first = String(fullName || "").trim().split(/\s+/)[0];
  return first || null;
}

async function loadOwner(admin: SupabaseClient, ownerId: string) {
  const { data } = await admin
    .from("profiles")
    .select("email, full_name")
    .eq("id", ownerId)
    .maybeSingle();
  const email = typeof data?.email === "string" ? data.email.trim() : "";
  if (!email) return null;
  return { email, firstName: firstNameOf(data?.full_name) };
}

async function loadStallAndOwner(admin: SupabaseClient, storeId: string) {
  const { data: store } = await admin
    .from("stores")
    .select("id, name, subdomain, owner_id, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();
  if (!store?.owner_id) return null;
  const owner = await loadOwner(admin, store.owner_id);
  if (!owner) return null;
  return {
    storeName: String(store.name || (store.stall_upgrade ? "Your store" : "Your stall")),
    upgraded: Boolean(store.stall_upgrade),
    subdomain: store.subdomain ? String(store.subdomain) : null,
    ...owner,
  };
}

/** Orders from before an upgrade still send these: our lines say "store" then, the name stays as typed. */
function worded(mail: { subject: string; html: string; text: string }, target: { storeName: string; upgraded: boolean }) {
  const say = (value: string) => (target.upgraded ? storeWording(value, [target.storeName]) : value);
  return { subject: say(mail.subject), html: say(mail.html), text: say(mail.text) };
}

export async function sendStallWelcomeEmail(
  admin: SupabaseClient,
  input: { storeId: string; stallName: string; subdomain: string | null; ownerId: string; fallbackEmail?: string | null }
): Promise<void> {
  try {
    const owner = await loadOwner(admin, input.ownerId);
    const to = owner?.email || input.fallbackEmail?.trim() || "";
    if (!to) return;
    const base = appBaseUrl();
    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com").replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const rendered = renderStallWelcome({
      stallName: input.stallName,
      firstName: owner?.firstName ?? null,
      dashboardUrl: `${base}/dashboard/stall`,
      stallUrl: input.subdomain ? `https://${input.subdomain}.${rootDomain}` : null,
    });
    await sendResendEmail({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: `stall-welcome-${input.storeId}`,
    });
  } catch (err) {
    console.error("[stalls-email] welcome failed:", input.storeId, err instanceof Error ? err.message : "unknown");
  }
}

export async function sendStallPayoutReleasedEmail(
  admin: SupabaseClient,
  input: { orderId: string; storeId: string; amountMinor: number; currency: string; transferId: string }
): Promise<void> {
  try {
    const target = await loadStallAndOwner(admin, input.storeId);
    if (!target) return;
    const rendered = renderPayoutReleased({
      stallName: target.storeName,
      firstName: target.firstName,
      amount: input.amountMinor / 100,
      currency: input.currency || "GBP",
      orderNumber: input.orderId.slice(0, 8).toUpperCase(),
      payoutsUrl: `${appBaseUrl()}/dashboard/stall/payouts`,
    });
    await sendResendEmail({
      to: target.email,
      ...worded(rendered, target),
      idempotencyKey: `stall-payout-${input.orderId}-${input.transferId}`,
    });
  } catch (err) {
    console.error("[stalls-email] payout failed:", input.orderId, err instanceof Error ? err.message : "unknown");
  }
}

export async function sendStallDisputeEmail(
  admin: SupabaseClient,
  input: {
    orderId: string;
    storeId: string;
    disputeId: string;
    status: DisputeStatus;
    amountMinor: number;
    currency: string;
    reason?: string | null;
    dueBy?: string | null;
    needsReview?: boolean;
  }
): Promise<void> {
  try {
    const target = await loadStallAndOwner(admin, input.storeId);
    if (!target) return;
    const rendered = renderDisputeNotice({
      stallName: target.storeName,
      firstName: target.firstName,
      status: input.status,
      orderNumber: input.orderId.slice(0, 8).toUpperCase(),
      amount: input.amountMinor / 100,
      currency: input.currency || "GBP",
      reason: input.reason ?? null,
      dueBy: input.dueBy ?? null,
      needsReview: input.needsReview,
      dashboardUrl: `${appBaseUrl()}/dashboard/stall/orders`,
    });
    await sendResendEmail({
      to: target.email,
      ...worded(rendered, target),
      idempotencyKey: `stall-dispute-${input.disputeId}-${input.status}`,
    });
  } catch (err) {
    console.error("[stalls-email] dispute failed:", input.disputeId, err instanceof Error ? err.message : "unknown");
  }
}

export async function sendStallPlanChangedEmail(
  admin: SupabaseClient,
  input: { storeId: string; event: StallPlanEvent; newPlanCode: string; previousPlanCode?: string | null; dedupeKey: string }
): Promise<void> {
  try {
    const target = await loadStallAndOwner(admin, input.storeId);
    if (!target) return;
    const rendered = renderStallPlanChanged({
      stallName: target.storeName,
      firstName: target.firstName,
      event: input.event,
      newPlanCode: input.newPlanCode,
      previousPlanCode: input.previousPlanCode ?? null,
      billingUrl: `${appBaseUrl()}/dashboard/stall/plan`,
    });
    await sendResendEmail({
      to: target.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: `stall-plan-${input.storeId}-${input.dedupeKey}`,
    });
  } catch (err) {
    console.error("[stalls-email] plan change failed:", input.storeId, err instanceof Error ? err.message : "unknown");
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sent when an admin marks a paid Stall Setup Service request as Done. */
export async function sendStallSetupDoneEmail(
  admin: SupabaseClient,
  input: { storeId: string; requestId: string }
): Promise<void> {
  try {
    const target = await loadStallAndOwner(admin, input.storeId);
    if (!target) return;
    const base = appBaseUrl();
    const dashboardUrl = `${base}/dashboard/stall`;
    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com")
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
    const stallUrl = target.subdomain ? `https://${target.subdomain}.${rootDomain}` : null;
    const greeting = target.firstName ? `Hi ${target.firstName},` : "Hi,";
    const safeName = escapeHtml(target.storeName);

    const subject = "Your stall is set up";
    const text = [
      greeting,
      "",
      `Your stall (${target.storeName}) is set up and ready to review.`,
      "Our temporary team editing access has now ended, and every change we made is listed in your stall dashboard.",
      "",
      `Open your stall dashboard: ${dashboardUrl}`,
      ...(stallUrl ? [`View your stall: ${stallUrl}`] : []),
      "",
      "PixeoCommerce",
    ].join("\n");

    const html = `<!doctype html>
<html>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141312;background:#fafafa;margin:0;padding:24px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e0da;border-radius:8px;padding:28px;">
      <p style="margin:0 0 12px;font-size:15px;">${escapeHtml(greeting)}</p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">Your stall is set up</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#4a443f;">
        We&apos;ve finished setting up <strong>${safeName}</strong>. Our temporary editing access has now ended, and every change we made is listed in your stall dashboard.
      </p>
      <p style="margin:20px 0 0;">
        <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#141312;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 18px;border-radius:6px;">
          Open your stall dashboard
        </a>
      </p>
      ${
        stallUrl
          ? `<p style="margin:14px 0 0;font-size:13px;color:#6b625d;">View your stall: <a href="${escapeHtml(stallUrl)}" style="color:#141312;">${escapeHtml(stallUrl)}</a></p>`
          : ""
      }
    </div>
  </body>
</html>`;

    await sendResendEmail({
      to: target.email,
      subject,
      html,
      text,
      idempotencyKey: `stall-setup-done-${input.requestId}`,
    });
  } catch (err) {
    console.error("[stalls-email] setup-done failed:", input.requestId, err instanceof Error ? err.message : "unknown");
  }
}
