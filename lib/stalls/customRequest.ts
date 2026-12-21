/**
 * PixeoCommerce Stalls — Custom Stall Request Validation & Founder Notification
 */
import { sendResendEmail } from "@/lib/email/resend";

export type CustomStallRequestStatus = "new" | "reviewing" | "quoted" | "closed";
export const CUSTOM_STALL_REQUEST_STATUSES = new Set<CustomStallRequestStatus>([
  "new",
  "reviewing",
  "quoted",
  "closed",
]);

export interface ParsedCustomStallRequest {
  contact_email: string;
  summary: string;
  budget_range: string;
  deadline: string | null;
  reference_urls: string[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const stripTags = (s: string) => s.replace(/<[^>]*>/g, "").trim();

export function parseCustomStallRequestInput(
  raw: Record<string, unknown> | null | undefined,
  fallbackEmail: string | null
): { ok: true; data: ParsedCustomStallRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Tell us what you want for your custom stall." };
  }

  const emailRaw =
    typeof raw.contact_email === "string" && raw.contact_email.trim()
      ? raw.contact_email.trim().toLowerCase()
      : (fallbackEmail ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(emailRaw) || emailRaw.length > 254) {
    return { ok: false, error: "Enter a valid contact email address." };
  }

  const summary = typeof raw.summary === "string" ? stripTags(raw.summary).slice(0, 2000) : "";
  if (summary.length < 10) {
    return { ok: false, error: "Describe what you want in at least 10 characters." };
  }

  const budget =
    typeof raw.budget_range === "string" ? stripTags(raw.budget_range).slice(0, 80) : "";
  if (!budget) {
    return { ok: false, error: "Choose or enter a budget range." };
  }

  const deadline =
    typeof raw.deadline === "string" && raw.deadline.trim()
      ? stripTags(raw.deadline).slice(0, 120)
      : null;

  const reference_urls: string[] = [];
  if (raw.reference_urls !== undefined && raw.reference_urls !== null) {
    if (!Array.isArray(raw.reference_urls) || raw.reference_urls.length > 5) {
      return { ok: false, error: "You can include up to 5 reference links." };
    }
    for (const item of raw.reference_urls) {
      if (typeof item !== "string" || !item.trim()) continue;
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(item.trim());
      } catch {
        return { ok: false, error: "Every reference link must be a valid https:// URL." };
      }
      if (parsedUrl.protocol !== "https:") {
        return { ok: false, error: "Reference links must start with https://." };
      }
      reference_urls.push(parsedUrl.toString().slice(0, 300));
    }
  }

  return {
    ok: true,
    data: {
      contact_email: emailRaw,
      summary,
      budget_range: budget,
      deadline,
      reference_urls,
    },
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Emails the founder via Resend when a stall owner submits a custom stall request. Never throws. */
export async function notifyFounderCustomStallRequest(input: {
  requestId: string;
  stallName: string;
  subdomain: string;
  contactEmail: string;
  budgetRange: string;
  deadline: string | null;
  summary: string;
  referenceUrls: string[];
}): Promise<void> {
  try {
    const to =
      process.env.FOUNDER_INQUIRIES_EMAIL ||
      process.env.ADMIN_ALERT_EMAIL ||
      process.env.RESEND_ORDERS_FROM_EMAIL ||
      "orders@pixeocommerce.com";
    const fromAddr = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
    const refsText =
      input.referenceUrls.length > 0 ? `\nReferences:\n${input.referenceUrls.join("\n")}` : "";
    const refsHtml =
      input.referenceUrls.length > 0
        ? `<p><strong>References:</strong><br/>${input.referenceUrls.map((u) => `<a href="${escapeHtml(u)}">${escapeHtml(u)}</a>`).join("<br/>")}</p>`
        : "";

    await sendResendEmail({
      to,
      from: `"PixeoCommerce Stalls" <${fromAddr}>`,
      subject: `Custom stall request: ${input.stallName} (${input.budgetRange})`,
      text: `New custom stall request from ${input.stallName} (${input.subdomain})\nContact: ${input.contactEmail}\nBudget: ${input.budgetRange}\nDeadline: ${input.deadline ?? "Flexible"}\n\nWhat they want:\n${input.summary}${refsText}`,
      html: `<p><strong>New custom stall request</strong></p><p><strong>Stall:</strong> ${escapeHtml(input.stallName)} (${escapeHtml(input.subdomain)})<br/><strong>Contact:</strong> ${escapeHtml(input.contactEmail)}<br/><strong>Budget:</strong> ${escapeHtml(input.budgetRange)}<br/><strong>Deadline:</strong> ${escapeHtml(input.deadline ?? "Flexible")}</p><p><strong>What they want:</strong><br/>${escapeHtml(input.summary).replace(/\n/g, "<br/>")}</p>${refsHtml}`,
      idempotencyKey: `custom-stall-request-${input.requestId}`,
    });
  } catch (err) {
    console.error("[custom-stall-request] founder email failed:", err instanceof Error ? err.message : "unknown");
  }
}
