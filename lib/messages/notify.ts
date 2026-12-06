import { sendResendEmail } from "@/lib/email/resend";
import { renderReplyEmail, type ReplyEmailInput } from "@/lib/email/replyEmail";

export async function sendMessageNotificationEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}): Promise<void> {
  if (!opts.to) return;
  const result = await sendResendEmail({
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    ...(opts.html ? { html: opts.html } : {}),
    ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
  });
  if (!result.ok) {
    console.warn("[messages/notify] Email notification failed:", result.error);
  }
}

export async function sendReplyNotificationEmail(
  opts: ReplyEmailInput & { to: string; idempotencyKey?: string }
): Promise<void> {
  if (!opts.to) return;
  const rendered = renderReplyEmail(opts);
  await sendMessageNotificationEmail({
    to: opts.to,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    idempotencyKey: opts.idempotencyKey,
  });
}
