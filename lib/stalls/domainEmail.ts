import { sendResendEmail } from "@/lib/email/resend";
import type { DomainOrderRow } from "./domainPurchase";

/** Tells the stall owner their domain is live. Never throws: the domain is live either way. */
export async function emailDomainLive(
  order: Pick<DomainOrderRow, "id" | "domain">,
  to: string | null | undefined
): Promise<boolean> {
  if (!to) return false;
  try {
    const res = await sendResendEmail({
      to,
      subject: `${order.domain} is live on your stall`,
      text: `Good news: ${order.domain} is registered, connected and live on your stall. Visitors can open your stall at https://${order.domain}.\n\nYou can see it any time under Stall > Domain in your dashboard.`,
      idempotencyKey: `stall-domain-live-${order.id}`,
    });
    return res.ok;
  } catch (err) {
    console.error("[stall-domain] live email failed", err instanceof Error ? err.message : "unknown");
    return false;
  }
}
