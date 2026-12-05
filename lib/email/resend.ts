export interface ResendSendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(amount: number, currency: string): string {
  const code = (currency || "GBP").toUpperCase();
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: code,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export async function sendResendEmail(opts: {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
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
    process.env.RESEND_FROM_EMAIL || "PixeoCommerce <notifications@pixeocommerce.com>";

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
      return { ok: false, error: errorMsg };
    }

    return { ok: true, id: parsed?.id };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Network error";
    console.error("[email/resend] Resend request failed:", {
      subject: opts.subject,
      error: errorMsg,
    });
    return { ok: false, error: errorMsg };
  }
}

export interface OrderEmailLineItem {
  name: string;
  quantity: number;
  lineTotal: number;
}

export async function sendOrderConfirmationEmail(opts: {
  to: string;
  customerName?: string | null;
  storeName: string;
  orderId: string;
  currency: string;
  subtotal: number;
  shippingCost: number;
  discountAmount: number;
  total: number;
  items: OrderEmailLineItem[];
}): Promise<ResendSendResult> {
  const shortRef = opts.orderId.slice(0, 8).toUpperCase();
  const greeting = opts.customerName ? `Hi ${opts.customerName},` : "Hi,";
  const itemLines = opts.items
    .map(
      (item) =>
        `- ${item.name} x${item.quantity} — ${formatMoney(item.lineTotal, opts.currency)}`
    )
    .join("\n");

  const text = [
    greeting,
    "",
    `Thank you for your order from ${opts.storeName}.`,
    `Order reference: #${shortRef}`,
    "",
    "Items:",
    itemLines || "- Order items recorded",
    "",
    `Subtotal: ${formatMoney(opts.subtotal, opts.currency)}`,
    ...(opts.shippingCost > 0
      ? [`Shipping: ${formatMoney(opts.shippingCost, opts.currency)}`]
      : []),
    ...(opts.discountAmount > 0
      ? [`Discount: -${formatMoney(opts.discountAmount, opts.currency)}`]
      : []),
    `Total paid: ${formatMoney(opts.total, opts.currency)}`,
    "",
    `Thanks for shopping with ${opts.storeName}.`,
  ].join("\n");

  const itemsHtml = opts.items
    .map(
      (item) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee;">${escapeHtml(item.name)} &times; ${item.quantity}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right;">${escapeHtml(formatMoney(item.lineTotal, opts.currency))}</td></tr>`
    )
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111;">
      <h2 style="margin-bottom:8px;">Order Confirmed (#${escapeHtml(shortRef)})</h2>
      <p>${escapeHtml(greeting)}</p>
      <p>Thank you for your order from <strong>${escapeHtml(opts.storeName)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tbody>${itemsHtml}</tbody>
      </table>
      <p style="margin:4px 0;">Subtotal: ${escapeHtml(formatMoney(opts.subtotal, opts.currency))}</p>
      ${opts.shippingCost > 0 ? `<p style="margin:4px 0;">Shipping: ${escapeHtml(formatMoney(opts.shippingCost, opts.currency))}</p>` : ""}
      ${opts.discountAmount > 0 ? `<p style="margin:4px 0;">Discount: -${escapeHtml(formatMoney(opts.discountAmount, opts.currency))}</p>` : ""}
      <p style="margin:8px 0;font-weight:bold;">Total paid: ${escapeHtml(formatMoney(opts.total, opts.currency))}</p>
    </div>
  `;

  return sendResendEmail({
    to: opts.to,
    subject: `Order confirmed (#${shortRef}) — ${opts.storeName}`,
    text,
    html,
    idempotencyKey: `order-confirm/${opts.orderId}`,
  });
}

export async function sendMerchantNewOrderEmail(opts: {
  to: string | string[];
  storeName: string;
  orderId: string;
  customerEmail?: string | null;
  customerName?: string | null;
  currency: string;
  total: number;
  items: OrderEmailLineItem[];
  idempotencyKey?: string;
}): Promise<ResendSendResult> {
  const shortRef = opts.orderId.slice(0, 8).toUpperCase();
  const dashboardBase =
    process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com";
  const itemLines = opts.items
    .map(
      (item) =>
        `- ${item.name} x${item.quantity} — ${formatMoney(item.lineTotal, opts.currency)}`
    )
    .join("\n");

  const text = [
    `New order received on ${opts.storeName}!`,
    `Order reference: #${shortRef}`,
    `Customer: ${opts.customerName || "Guest"}${opts.customerEmail ? ` (${opts.customerEmail})` : ""}`,
    `Total: ${formatMoney(opts.total, opts.currency)}`,
    "",
    "Items:",
    itemLines || "- See dashboard for line items",
    "",
    `View orders: ${dashboardBase}/dashboard/orders`,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111;">
      <h2 style="margin-bottom:8px;">New order on ${escapeHtml(opts.storeName)} (#${escapeHtml(shortRef)})</h2>
      <p><strong>Customer:</strong> ${escapeHtml(opts.customerName || "Guest")}${opts.customerEmail ? ` (${escapeHtml(opts.customerEmail)})` : ""}</p>
      <p><strong>Total:</strong> ${escapeHtml(formatMoney(opts.total, opts.currency))}</p>
      <ul>${opts.items.map((item) => `<li>${escapeHtml(item.name)} &times; ${item.quantity} — ${escapeHtml(formatMoney(item.lineTotal, opts.currency))}</li>`).join("")}</ul>
      <p><a href="${escapeHtml(dashboardBase)}/dashboard/orders">View order in PixeoCommerce Dashboard</a></p>
    </div>
  `;

  return sendResendEmail({
    to: opts.to,
    subject: `New order #${shortRef} (${formatMoney(opts.total, opts.currency)}) — ${opts.storeName}`,
    text,
    html,
    idempotencyKey: opts.idempotencyKey || `merchant-alert/${opts.orderId}`,
  });
}

export async function sendStoreReadyWelcomeEmail(opts: {
  to: string;
  storeName: string;
  subdomain?: string | null;
}): Promise<ResendSendResult> {
  const dashboardBase =
    process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com";
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";
  const storefrontUrl = opts.subdomain
    ? `https://${opts.subdomain}.${rootDomain}`
    : null;

  const text = [
    `Welcome to PixeoCommerce!`,
    "",
    `Your store "${opts.storeName}" is ready in your PixeoCommerce dashboard.`,
    ...(storefrontUrl ? [`Storefront URL: ${storefrontUrl}`] : []),
    `Dashboard: ${dashboardBase}/dashboard`,
    "",
    "Next steps:",
    "1. Connect your Stripe account in Dashboard -> Settings to accept payments.",
    "2. Review your branding, products, and shipping rates.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111;">
      <h2 style="margin-bottom:8px;">Your store ${escapeHtml(opts.storeName)} is ready</h2>
      <p>Welcome to PixeoCommerce! Your store is now connected to your dashboard.</p>
      ${storefrontUrl ? `<p><strong>Storefront:</strong> <a href="${escapeHtml(storefrontUrl)}">${escapeHtml(storefrontUrl)}</a></p>` : ""}
      <p><strong>Dashboard:</strong> <a href="${escapeHtml(dashboardBase)}/dashboard">${escapeHtml(dashboardBase)}/dashboard</a></p>
      <ol>
        <li>Connect your Stripe account in Settings to accept payments.</li>
        <li>Review your branding, products, and shipping rates.</li>
      </ol>
    </div>
  `;

  return sendResendEmail({
    to: opts.to,
    subject: `Your store "${opts.storeName}" is ready on PixeoCommerce`,
    text,
    html,
  });
}
