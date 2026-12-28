import type { SupabaseClient } from "@supabase/supabase-js";
import { getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { verifyAccessToken } from "@/lib/storefront/access";

import {
  NEWSLETTER_SUCCESS_MESSAGE,
  NEWSLETTER_FULL_MESSAGE,
  NEWSLETTER_PREVIEW_MESSAGE,
} from "@/lib/newsletter/messages";

export { NEWSLETTER_SUCCESS_MESSAGE, NEWSLETTER_FULL_MESSAGE, NEWSLETTER_PREVIEW_MESSAGE };

export interface NewsletterSubscribeInput {
  storeId?: string | null;
  subdomain?: string | null;
  email: string;
  consentText?: string | null;
  sourcePage?: string | null;
  honeypot?: string | null;
  clientIp?: string | null;
  accessToken?: string | null;
}

const ipHits = new Map<string, number[]>();
const storeHits = new Map<string, number[]>();

function isRateLimited(
  bucket: Map<string, number[]>,
  key: string,
  maxRequests: number,
  windowMs: number,
  now: number
): boolean {
  const recent = (bucket.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    bucket.set(key, recent);
    return true;
  }
  recent.push(now);
  bucket.set(key, recent);
  return false;
}

export function resetNewsletterRateLimitsForTest() {
  ipHits.clear();
  storeHits.clear();
}

export async function processNewsletterSubscribe(
  admin: SupabaseClient,
  input: NewsletterSubscribeInput,
  opts?: { nowMs?: number }
): Promise<
  | { ok: true; status: "subscribed" | "duplicate" | "ignored"; message: string }
  | { ok: false; statusCode: number; error: string; full?: boolean }
> {
  // Hidden bot trap: silently pretend it succeeded without storing anything.
  if (typeof input.honeypot === "string" && input.honeypot.trim().length > 0) {
    return { ok: true, status: "ignored", message: NEWSLETTER_SUCCESS_MESSAGE };
  }

  const email = input.email.trim().toLowerCase().slice(0, 254);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, statusCode: 400, error: "Please enter a valid email address." };
  }

  const now = opts?.nowMs ?? Date.now();
  const ipKey = (input.clientIp || "").trim();
  if (ipKey && ipKey !== "unknown" && isRateLimited(ipHits, ipKey, 10, 60_000, now)) {
    return {
      ok: false,
      statusCode: 429,
      error: "Too many sign-ups right now. Please try again in a moment.",
    };
  }

  let query = admin
    .from("stores")
    .select(
      "id, subdomain, current_plan_name, public_status, billing_status, is_disabled, access_mode, storefront_password_version, trial_ends_at, created_at, stall_closed_at, stall_paused"
    );

  if (input.storeId) {
    query = query.eq("id", input.storeId);
  } else if (input.subdomain) {
    query = query.eq("subdomain", input.subdomain.toLowerCase());
  } else {
    return { ok: false, statusCode: 400, error: "Site identifier is required." };
  }

  const { data: store, error: storeErr } = await query.maybeSingle();
  if (storeErr || !store) {
    return { ok: false, statusCode: 404, error: "This site could not be found." };
  }

  const state = getEffectiveState(store as any);
  const unlockedPasswordSite =
    state === "password_locked" &&
    typeof (store as any).storefront_password_version === "number" &&
    (await verifyAccessToken(input.accessToken ?? undefined, {
      storeId: store.id,
      version: (store as any).storefront_password_version,
    }));

  if (!isStorePubliclyAccessible(state) && !unlockedPasswordSite) {
    return { ok: false, statusCode: 403, error: NEWSLETTER_FULL_MESSAGE, full: true };
  }

  if (isRateLimited(storeHits, store.id, 60, 60_000, now)) {
    return {
      ok: false,
      statusCode: 429,
      error: "Too many sign-ups right now. Please try again in a moment.",
    };
  }

  const consentText = (input.consentText || "").trim().slice(0, 500);
  const sourcePage = (input.sourcePage || "/").trim().slice(0, 300) || "/";

  const { data, error } = await admin.rpc("subscribe_newsletter_visitor", {
    p_store_id: store.id,
    p_email: email,
    p_consent_text: consentText,
    p_source_page: sourcePage,
  });

  if (error) {
    return {
      ok: false,
      statusCode: 500,
      error: "Could not save your sign-up right now. Please try again.",
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const rpcStatus = row?.status as string | undefined;

  if (rpcStatus === "full") {
    return { ok: false, statusCode: 409, error: NEWSLETTER_FULL_MESSAGE, full: true };
  }

  // Both 'subscribed' and 'duplicate' return the exact same message so we never reveal
  // whether an email address was already on the list.
  return {
    ok: true,
    status: rpcStatus === "duplicate" ? "duplicate" : "subscribed",
    message: NEWSLETTER_SUCCESS_MESSAGE,
  };
}
