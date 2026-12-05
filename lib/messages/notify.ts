import { sendResendEmail } from "@/lib/email/resend";

export async function sendMessageNotificationEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  if (!opts.to) return;
  const result = await sendResendEmail({
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
  });
  if (!result.ok) {
    console.warn("[messages/notify] Email notification failed:", result.error);
  }
}
