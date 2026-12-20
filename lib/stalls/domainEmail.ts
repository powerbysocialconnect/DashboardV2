import { renderStallEmail } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import type { DomainOrderRow } from "./domainPurchase";

/** Tells the stall owner their domain is live using the branded stall email template. Never throws. */
export async function emailDomainLive(
  order: Pick<DomainOrderRow, "id" | "domain">,
  to: string | null | undefined,
  stallName?: string | null
): Promise<boolean> {
  if (!to) return false;
  try {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
    const domainUrl = `https://${order.domain}`;
    const label = stallName?.trim() || "Your stall";
    const rendered = renderStallEmail({
      brand: {
        name: label,
        storefrontUrl: domainUrl,
        isStall: true,
      },
      subject: `${order.domain} is live on your stall`,
      preheader: `Visitors can now open your stall at ${domainUrl}.`,
      headline: "Your domain is live",
      intro: `Good news: ${order.domain} is registered, connected, and live on your stall. Visitors can open your stall at ${domainUrl}.`,
      cta: { label: "Manage your domain", url: `${appUrl}/dashboard/stall/domain` },
      facts: [
        ["Domain", order.domain],
        ["Status", "Live"],
      ],
      note: "It can occasionally take a few minutes for every visitor's network to see the new address.",
      unsubscribeUrl: `${appUrl}/dashboard/stall/domain`,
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
