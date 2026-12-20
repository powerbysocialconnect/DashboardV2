import { renderStallEmail } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import type { DomainOrderRow } from "./domainPurchase";
import { laneDomainPath, laneOrStall, type DomainLane } from "./domainLane";

/** Brand flags and footer wording for the owner's lane: stall, store or website (never mixed). */
function laneBrand(lane: DomainLane, name: string | null | undefined, domain: string) {
  return {
    brand: { name: name?.trim() || `Your ${lane}`, storefrontUrl: `https://${domain}`, isStall: lane === "stall", isWebsite: lane === "website" },
    unsubscribeLabel: lane === "stall" ? "Turn off stall emails" : "Manage your domain",
  };
}

/** Tells the stall owner their domain is live using the branded stall email template. Never throws. */
export async function emailDomainLive(
  order: Pick<DomainOrderRow, "id" | "domain"> & { lane?: DomainOrderRow["lane"] },
  to: string | null | undefined,
  stallName?: string | null
): Promise<boolean> {
  if (!to) return false;
  try {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
    const domainUrl = `https://${order.domain}`;
    const lane = laneOrStall(order.lane);
    const { brand, unsubscribeLabel } = laneBrand(lane, stallName, order.domain);
    const rendered = renderStallEmail({
      brand,
      subject: `${order.domain} is live on your ${lane}`,
      preheader: `Visitors can now open your ${lane} at ${domainUrl}.`,
      headline: "Your domain is live",
      intro: `Good news: ${order.domain} is registered, connected, and live on your ${lane}. Visitors can open your ${lane} at ${domainUrl}.`,
      cta: { label: "Manage your domain", url: `${appUrl}${laneDomainPath(lane)}` },
      facts: [
        ["Domain", order.domain],
        ["Status", "Live"],
      ],
      note: "It can occasionally take a few minutes for every visitor's network to see the new address.",
      unsubscribeUrl: `${appUrl}${laneDomainPath(lane)}`,
      unsubscribeLabel,
    });

    const res = await sendResendEmail({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: `stall-domain-live-${order.id}`,
    });
    return res.ok;
  } catch (err) {
    console.error("[stall-domain] live email failed", err instanceof Error ? err.message : "unknown");
    return false;
  }
}

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
}

/** Tells the owner their domain renews soon (their yearly payment is taken by Stripe; we renew it at the registrar). */
export async function emailDomainRenewalReminder(
  order: Pick<DomainOrderRow, "id" | "domain" | "expires_at"> & { lane?: DomainOrderRow["lane"] },
  to: string | null | undefined,
  stallName?: string | null
): Promise<boolean> {
  if (!to) return false;
  try {
    const when = order.expires_at ? new Date(order.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "soon";
    const lane = laneOrStall(order.lane);
    const { brand, unsubscribeLabel } = laneBrand(lane, stallName, order.domain);
    const rendered = renderStallEmail({
      brand,
      subject: `${order.domain} renews on ${when}`,
      preheader: `Your yearly domain payment for ${order.domain} is coming up.`,
      headline: "Your domain renews soon",
      intro: `${order.domain} is due to renew on ${when}. We take your yearly payment and renew it for you. If you do not want it to renew, contact us before that date.`,
      cta: { label: "Manage your domain", url: `${appUrl()}${laneDomainPath(lane)}` },
      facts: [
        ["Domain", order.domain],
        ["Renews", when],
      ],
      unsubscribeUrl: `${appUrl()}${laneDomainPath(lane)}`,
      unsubscribeLabel,
    });
    const res = await sendResendEmail({ to, subject: rendered.subject, html: rendered.html, text: rendered.text, idempotencyKey: `stall-domain-renew-owner-${order.id}` });
    return res.ok;
  } catch (err) {
    console.error("[stall-domain] renewal reminder email failed", err instanceof Error ? err.message : "unknown");
    return false;
  }
}

/** Alerts the admin (ADMIN_NOTIFICATION_EMAIL): a paid domain order is waiting, or a domain needs renewing. Never throws. */
export async function emailAdminDomainAlert(
  kind: "new_order" | "renewal_due",
  order: Pick<DomainOrderRow, "id" | "domain" | "expires_at"> & { lane?: DomainOrderRow["lane"] },
  stallName?: string | null
): Promise<boolean> {
  const to = (process.env.ADMIN_NOTIFICATION_EMAIL || "").trim();
  if (!to) {
    console.warn("[stall-domain] ADMIN_NOTIFICATION_EMAIL is not set: nobody is told about domain orders and renewals. Set it; the queue sends the waiting alerts when it is.");
    return false;
  }
  try {
    const lane = laneOrStall(order.lane);
    const link = `${appUrl()}/admin/stalls`;
    const isNew = kind === "new_order";
    const subject = isNew ? `Domain to register (${lane}): ${order.domain}` : `Domain to renew (${lane}): ${order.domain}`;
    const text = isNew
      ? `A ${lane} paid for ${order.domain}${stallName ? ` (${stallName})` : ""}. Register it at Cloudflare (cheapest renewal), then mark it purchased and connect it in Admin > Stalls > Domains: ${link}`
      : `${order.domain}${stallName ? ` (${stallName})` : ""} expires on ${order.expires_at ?? "soon"}. Renew it at Cloudflare (cheapest renewal), then press "Mark renewed" in Admin > Stalls > Domains: ${link}`;
    const res = await sendResendEmail({ to, subject, text, idempotencyKey: `stall-domain-admin-${kind}-${order.id}` });
    return res.ok;
  } catch (err) {
    console.error("[stall-domain] admin alert email failed", err instanceof Error ? err.message : "unknown");
    return false;
  }
}
