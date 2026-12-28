import type { SupabaseClient } from "@supabase/supabase-js";
import { getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { verifyAccessToken } from "@/lib/storefront/access";

import { checkStallRateLimit } from "@/lib/stalls/rateLimit";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  NEWSLETTER_SUCCESS_MESSAGE,
  NEWSLETTER_FULL_MESSAGE,
  NEWSLETTER_PREVIEW_MESSAGE,
} from "@/lib/newsletter/messages";

export { NEWSLETTER_SUCCESS_MESSAGE, NEWSLETTER_FULL_MESSAGE, NEWSLETTER_PREVIEW_MESSAGE };

export interface NewsletterSubscribeInput {
  storeId?: string | null;
  subdomain?: string | null;
  email: string;
  sourcePage?: string | null;
  honeypot?: string | null;
  clientIp?: string | null;
  accessToken?: string | null;
}

/**
 * Rate limits use the shared database limiter (check_stall_rate_limit, a generic keyed counter),
 * so they hold across every server instance. Keys are IP / site ids only, never email addresses.
 */
// A limiter outage must not stop sign-ups (the list cap and the bot trap still apply), so it fails open.
const IP_LIMIT = { max: 10, windowSeconds: 60 };
const STORE_LIMIT = { max: 60, windowSeconds: 60 };

/** Kept so older tests can still call it; the limiter state now lives in the database. */
export function resetNewsletterRateLimitsForTest() {}

function pickConsent(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

/**
 * The consent line recorded with a sign-up comes from the site's own saved settings, never from
 * the browser, so it cannot be empty or invented by the visitor.
 */
export async function readStoreConsentText(admin: SupabaseClient, storeId: string): Promise<string> {
  try {
    const { data } = await admin
      .from("store_theme_configs")
      .select("theme_settings, homepage_layout")
      .eq("store_id", storeId)
      .maybeSingle();
    const settings = (data as any)?.theme_settings;
    const fromMap = pickConsent(settings?.sections?.newsletter?.consentText);
    if (fromMap) return fromMap;
    for (const list of [settings?.sections, (data as any)?.homepage_layout]) {
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (entry?.type === "newsletter" || entry?.id === "newsletter") {
          const text = pickConsent(entry?.consentText ?? entry?.settings?.consentText);
          if (text) return text;
        }
      }
    }
  } catch {
    // fall through to the default line
  }
  return DEFAULT_NEWSLETTER_CONSENT;
}

export async function processNewsletterSubscribe(
  admin: SupabaseClient,
  input: NewsletterSubscribeInput,
  _opts?: { nowMs?: number }
): Promise<
  | { ok: true; status: "subscribed" | "duplicate" | "ignored"; message: string }
  | { ok: false; statusCode: number; error: string; full?: boolean }
> {
  // Hidden bot trap: silently pretend it succeeded without storing anything.
  if (typeof input.honeypot === "string" && input.honeypot.trim().length > 0) {
    return { ok: true, status: "ignored", message: NEWSLETTER_SUCCESS_MESSAGE };
  }

  // An over-long address is refused, never cut short (a cut address would be a different person's).
  const email = input.email.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, statusCode: 400, error: "Please enter a valid email address." };
  }

  const ipKey = (input.clientIp || "").trim();
  if (
    ipKey &&
    ipKey !== "unknown" &&
    !(await checkStallRateLimit(admin, `newsletter:ip:${ipKey}`, IP_LIMIT.max, IP_LIMIT.windowSeconds, {
      failClosedInProd: false,
    }))
  ) {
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

  if (!(await checkStallRateLimit(admin, `newsletter:store:${store.id}`, STORE_LIMIT.max, STORE_LIMIT.windowSeconds, {
      failClosedInProd: false,
    }))) {
    return {
      ok: false,
      statusCode: 429,
      error: "Too many sign-ups right now. Please try again in a moment.",
    };
  }

  const consentText = await readStoreConsentText(admin, store.id);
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
