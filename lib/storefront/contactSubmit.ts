import type { SupabaseClient } from "@supabase/supabase-js";
import { getPlan } from "@/lib/billing/plans";
import { sendResendEmail } from "@/lib/email/resend";
import { escapeHtml } from "@/lib/email/render";
import { getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { verifyAccessToken } from "@/lib/storefront/access";
import { loadContactNeed } from "@/lib/portfolio/loadProjects";

export interface StorefrontContactInput {
  storeId?: string | null;
  subdomain?: string | null;
  name: string;
  email: string;
  message: string;
  honeypot?: string | null;
  /** The visitor's "what do you need" choice. Optional; must be one of the owner's choices. */
  need?: unknown;
  clientIp?: string | null;
  accessToken?: string | null;
}

const ipHits = new Map<string, number[]>();
const storeHits = new Map<string, number[]>();

function isRateLimited(bucket: Map<string, number[]>, key: string, maxRequests: number, windowMs: number, now: number): boolean {
  const recent = (bucket.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    bucket.set(key, recent);
    return true;
  }
  recent.push(now);
  bucket.set(key, recent);
  return false;
}

export function resetContactRateLimitsForTest() {
  ipHits.clear();
  storeHits.clear();
}

export function sanitizeFromDisplayName(raw: string): string {
  return raw.replace(/["'<>\r\n]/g, "").trim().slice(0, 80) || "PixeoCommerce Site";
}

export async function processStorefrontContact(
  admin: SupabaseClient,
  input: StorefrontContactInput,
  opts?: {
    sendEmailFn?: typeof sendResendEmail;
    nowMs?: number;
  }
): Promise<
  | { ok: true; messageId: string; emailedOwner: boolean; ignored?: boolean }
  | { ok: false; status: number; error: string }
> {
  // Hidden honeypot field: silently succeed without storing or emailing
  if (typeof input.honeypot === "string" && input.honeypot.trim().length > 0) {
    return { ok: true, messageId: "ignored", emailedOwner: false, ignored: true };
  }

  const name = input.name.trim().slice(0, 120);
  const email = input.email.trim().slice(0, 160);
  const message = input.message.trim().slice(0, 4000);

  if (!name || !email || !message) {
    return { ok: false, status: 400, error: "Name, email, and message are required." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, status: 400, error: "Please enter a valid email address." };
  }

  const now = opts?.nowMs ?? Date.now();
  const ipKey = (input.clientIp || "").trim();
  if (ipKey && isRateLimited(ipHits, ipKey, 5, 60_000, now)) {
    return { ok: false, status: 429, error: "Too many messages sent. Please try again shortly." };
  }

  let query = admin
    .from("stores")
    .select(
      "id, name, subdomain, owner_id, contact_email, current_plan_name, public_status, billing_status, is_disabled, access_mode, storefront_password_version, trial_ends_at, created_at"
    );

  if (input.storeId) {
    query = query.eq("id", input.storeId);
  } else if (input.subdomain) {
    query = query.eq("subdomain", input.subdomain.toLowerCase());
  } else {
    return { ok: false, status: 400, error: "Store identifier is required." };
  }

  const { data: store } = await query.maybeSingle();
  if (!store) {
    return { ok: false, status: 404, error: "Store not found." };
  }

  const state = getEffectiveState(store);
  const unlockedPasswordSite =
    state === "password_locked" &&
    typeof (store as any).storefront_password_version === "number" &&
    (await verifyAccessToken(input.accessToken ?? undefined, {
      storeId: store.id,
      version: (store as any).storefront_password_version,
    }));

  if (!isStorePubliclyAccessible(state) && !unlockedPasswordSite) {
    return { ok: false, status: 403, error: "This website is not accepting contact messages." };
  }

  if (isRateLimited(storeHits, store.id, 20, 60_000, now)) {
    return { ok: false, status: 429, error: "Too many messages sent. Please try again shortly." };
  }

  let need: string | null = null;
  if (input.need !== undefined && input.need !== null && input.need !== "") {
    const settings = await loadContactNeed(admin, store.id);
    if (typeof input.need !== "string" || !settings?.options.includes(input.need)) {
      return { ok: false, status: 400, error: "Please pick one of the listed choices." };
    }
    need = input.need;
  }

  const parts = name.split(/\s+/);
  const firstName = parts[0] || name;
  const lastName = parts.slice(1).join(" ") || "-";

  const { data: inserted, error: insertError } = await admin
    .from("contact_messages")
    .insert({
      store_id: store.id,
      first_name: firstName,
      last_name: lastName,
      email,
      company: store.name || store.subdomain || "Website",
      subject: `[${store.name || store.subdomain}] Website message from ${name}`,
      message,
      // Only sent when chosen, so the form keeps working before the column exists.
      ...(need ? { need_option: need } : {}),
      viewed: false,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return { ok: false, status: 500, error: insertError?.message || "Could not save message." };
  }

  const plan = getPlan(store.current_plan_name);
  let emailedOwner = false;

  if (plan.features.contactEmailNotify) {
    let recipient = typeof store.contact_email === "string" ? store.contact_email.trim() : "";
    if (!recipient && store.owner_id && admin.auth?.admin?.getUserById) {
      const { data: ownerData } = await admin.auth.admin.getUserById(store.owner_id);
      recipient = ownerData?.user?.email || "";
    }

    if (recipient) {
      const sender = opts?.sendEmailFn ?? sendResendEmail;
      const storeLabel = sanitizeFromDisplayName(store.name || store.subdomain || "Your website");
      const res = await sender({
        from: `${storeLabel} via PixeoCommerce <${process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com"}>`,
        to: recipient,
        subject: `New contact message on ${storeLabel}`,
        html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="margin:0 0 12px;font-size:18px;">New message from ${escapeHtml(name)}</h2>
          <p style="margin:0 0 8px;color:#52525b;font-size:14px;"><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
          ${need ? `<p style="margin:0 0 8px;color:#52525b;font-size:14px;"><strong>Needs:</strong> ${escapeHtml(need)}</p>` : ""}
          <p style="margin:16px 0 0;white-space:pre-wrap;font-size:14px;line-height:1.6;">${escapeHtml(message)}</p>
        </div>`,
        text: `New message on ${storeLabel}\nFrom: ${name} (${email})${need ? `\nNeeds: ${need}` : ""}\n\n${message}`,
        idempotencyKey: `site-contact-${inserted.id}`,
      });
      emailedOwner = res.ok;
    }
  }

  return { ok: true, messageId: inserted.id, emailedOwner };
}
