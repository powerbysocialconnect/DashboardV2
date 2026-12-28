/**
 * Stall emails. Server only. Buyer and seller never see each other's email address:
 * the brand carries no help address, and every reply goes through the chat.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderStallEmail } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import { chatToken, unsubscribeToken } from "./chatToken";
import { stallEmailContent, type StallEmailKind } from "./emailContent";
import { loadStallLook, type ChatStall } from "./messaging";
import { loadActiveCoOwnerEmails } from "./members";

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");

export const unsubscribeUrl = (email: string) =>
  `${appUrl()}/stall-chat/unsubscribe?email=${encodeURIComponent(email)}&k=${unsubscribeToken(email)}`;

async function ownerEmail(admin: SupabaseClient, ownerId: string | null) {
  if (!ownerId) return null;
  const { data } = await admin.auth.admin.getUserById(ownerId);
  return data.user?.email?.toLowerCase() ?? null;
}

export interface NotifyInput {
  kind: StallEmailKind;
  to: "buyer" | "seller";
  stall: ChatStall;
  thread: { id: string; buyer_email: string; buyer_name: string; item_title: string | null; token_version?: number };
  text?: string | null;
  facts?: [string, string][];
  /** Makes a retried request send one email, not two. */
  eventId: string;
}

/** Never throws: a failed email must not fail the message or offer that was already saved. */
export async function notifyStall(admin: SupabaseClient, input: NotifyInput): Promise<void> {
  try {
    const { stall, thread } = input;
    const recipients: string[] = [];
    if (input.to === "buyer") {
      if (thread.buyer_email) recipients.push(thread.buyer_email.toLowerCase());
    } else {
      const [mainEmail, coOwnerEmails] = await Promise.all([
        ownerEmail(admin, stall.ownerId),
        loadActiveCoOwnerEmails(admin, stall.id),
      ]);
      if (mainEmail) recipients.push(mainEmail);
      for (const co of coOwnerEmails) {
        if (!recipients.includes(co)) recipients.push(co);
      }
    }
    if (recipients.length === 0) return;

    const look = await loadStallLook(admin, stall.id);
    const url =
      input.to === "buyer"
        ? `${appUrl()}/stall-chat/${thread.id}?k=${chatToken(thread.id, thread.token_version ?? 0)}`
        : `${appUrl()}/dashboard/stall/messages/${thread.id}`;
    const address = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
    const fromName = stall.name.replace(/["<>\r\n\\]/g, "").trim() || "PixeoCommerce";

    for (let i = 0; i < recipients.length; i++) {
      const email = recipients[i];
      const { data: optedOut } = await admin
        .from("stall_email_optouts")
        .select("email")
        .eq("email", email)
        .maybeSingle();
      if (optedOut) continue;

      const rendered = renderStallEmail(
        stallEmailContent({
          kind: input.kind,
          to: input.to,
          brand: { name: stall.name, logoUrl: stall.logoUrl, accent: look?.colours.accent ?? null },
          buyerName: thread.buyer_name,
          itemTitle: thread.item_title,
          text: input.text,
          facts: input.facts,
          url,
          unsubscribeUrl: unsubscribeUrl(email),
          storeCheckout: stall.storeCheckout,
        })
      );
      await sendResendEmail({
        to: email,
        from: `"${fromName} on PixeoCommerce" <${address}>`,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey:
          i === 0
            ? `stall-${input.kind}-${input.to}-${input.eventId}`
            : `stall-${input.kind}-${input.to}-${input.eventId}-m${i}`,
      });
    }
  } catch (err) {
    console.error("[stall-email] failed", input.kind, err instanceof Error ? err.message : "unknown");
  }
}
