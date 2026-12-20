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
    .select("id, name, subdomain, owner_id")
    .eq("id", storeId)
    .maybeSingle();
  if (!store?.owner_id) return null;
  const owner = await loadOwner(admin, store.owner_id);
  if (!owner) return null;
  return {
    storeName: String(store.name || "Your stall"),
    subdomain: store.subdomain ? String(store.subdomain) : null,
    ...owner,
  };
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
      payoutsUrl: `${appBaseUrl()}/dashboard/stall/money`,
    });
    await sendResendEmail({
      to: target.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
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
      dashboardUrl: `${appBaseUrl()}/dashboard/stall/orders`,
    });
    await sendResendEmail({
      to: target.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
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
