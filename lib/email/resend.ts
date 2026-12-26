export interface ResendSendResult {
  ok: boolean;
  id?: string;
  error?: string;
  /** HTTP status code when Resend returned a non-2xx response. */
  status?: number;
  /** True for transient failures (network errors, timeouts, 429, 5xx). */
  retryable?: boolean;
  /** True when delivery outcome is unknown (timeout, network error, or 5xx server error). */
  outcomeUnknown?: boolean;
}

export interface ResendAttachment {
  filename: string;
  /** Base64-encoded file content. */
  content: string;
  content_type?: string;
}

export async function sendResendEmail(opts: {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  from?: string;
  idempotencyKey?: string;
  attachments?: ResendAttachment[];
}): Promise<ResendSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const recipients = (Array.isArray(opts.to) ? opts.to : [opts.to])
    .map((r) => r.trim())
    .filter(Boolean);

  if (!apiKey) {
    console.warn("[email/resend] RESEND_API_KEY is not configured; skipping email:", opts.subject);
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }
  if (recipients.length === 0) {
    return { ok: false, error: "No recipient email address" };
  }

  const from =
    opts.from || process.env.RESEND_FROM_EMAIL || "PixeoCommerce <notifications@pixeocommerce.com>";

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(opts.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: opts.subject,
        text: opts.text,
        ...(opts.html ? { html: opts.html } : {}),
        ...(opts.attachments && opts.attachments.length > 0
          ? { attachments: opts.attachments }
          : {}),
      }),
    });

    const rawBody = await response.text();
    let parsed: { id?: string; message?: string; error?: string } | null = null;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const errorMsg = parsed?.message || parsed?.error || rawBody || `HTTP ${response.status}`;
      console.error("[email/resend] Resend API rejected email:", {
        status: response.status,
        subject: opts.subject,
        error: errorMsg,
      });
      const is5xx = response.status >= 500;
      const is429 = response.status === 429;
      return {
        ok: false,
        error: errorMsg,
        status: response.status,
        retryable: is429 || is5xx,
        ...(is5xx ? { outcomeUnknown: true } : {}),
      };
    }

    return { ok: true, id: parsed?.id };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Network error";
    console.error("[email/resend] Resend request failed:", {
      subject: opts.subject,
      error: errorMsg,
    });
    return { ok: false, error: errorMsg, retryable: true, outcomeUnknown: true };
  }
}
