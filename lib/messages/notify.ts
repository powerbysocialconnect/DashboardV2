export async function sendMessageNotificationEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !opts.to) return;

  const from =
    process.env.RESEND_FROM_EMAIL || "PixeoCommerce <notifications@pixeocommerce.com>";

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: opts.subject,
        text: opts.text,
      }),
    });
  } catch (err) {
    console.warn("[messages/notify] Email notification failed:", err);
  }
}
