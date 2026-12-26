/**
 * PixeoCommerce Stalls — Server-side self-buying block.
 *
 * Refuses checkout when the buyer is the stall's owner or an active co-owner,
 * matched by account ID or by email (trimmed, case-insensitive).
 * Never trusts client-supplied roles, owner IDs, or comparison results, and
 * never leaks anyone's email or account details in error responses.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const STALL_SELF_BUY_ERROR = "You can't buy from your own stall.";
export const STALL_SELF_BUY_GUEST_ERROR = "We can't take this order. Please contact the stall.";

/**
 * Distinguishes a real auth/network/server outage from an expected expired, missing, or invalid
 * browser session so checkout fails closed on outages while letting guests with stale cookies pay.
 */
export function isAuthLookupServerFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return true;
  const err = error as { status?: unknown; name?: unknown; message?: unknown; code?: unknown };
  const name = typeof err.name === "string" ? err.name : "";
  const msg = typeof err.message === "string" ? err.message.toLowerCase() : "";
  const status = typeof err.status === "number" ? err.status : null;

  if (name === "AuthRetryableFetchError") return true;
  if (status !== null) {
    if (status === 0 || status === 429 || status >= 500) return true;
    if (status >= 400 && status < 500) return false;
  }
  if (
    name === "AuthSessionMissingError" ||
    /session\s*missing|jwt|token|expired|not\s+found|invalid\s+claim|unauthorized/.test(msg)
  ) {
    return false;
  }
  return true;
}

export function normalizeSelfBuyEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

function normalizeId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function isSelfBuyMatch(input: {
  ownerUserIds: Iterable<string>;
  ownerEmails: Iterable<string>;
  buyerUserIds: Iterable<string | null | undefined>;
  buyerEmails: Iterable<string | null | undefined>;
}): boolean {
  const ownerIds = new Set<string>();
  for (const id of input.ownerUserIds) {
    const clean = normalizeId(id);
    if (clean) ownerIds.add(clean);
  }
  for (const id of input.buyerUserIds) {
    const clean = normalizeId(id);
    if (clean && ownerIds.has(clean)) return true;
  }

  const ownerEmailSet = new Set<string>();
  for (const email of input.ownerEmails) {
    const clean = normalizeSelfBuyEmail(email);
    if (clean) ownerEmailSet.add(clean);
  }
  for (const email of input.buyerEmails) {
    const clean = normalizeSelfBuyEmail(email);
    if (clean && ownerEmailSet.has(clean)) return true;
  }

  return false;
}

export async function loadStallOwnerAndCoOwnerIdentities(
  admin: SupabaseClient,
  store: { id: string; owner_id?: string | null },
  options?: { includeEmails?: boolean; includePastCoOwners?: boolean }
): Promise<
  | { ok: true; userIds: Set<string>; emails: Set<string> }
  | { ok: false; error: string }
> {
  const userIds = new Set<string>();
  const ownerId = normalizeId(store.owner_id);
  if (ownerId) userIds.add(ownerId);

  let membersQuery = admin
    .from("stall_members")
    .select("user_id")
    .eq("store_id", store.id)
    .eq("role", "co_owner");
  if (!options?.includePastCoOwners) {
    membersQuery = membersQuery.eq("status", "active");
  }
  const { data: members, error: membersError } = await membersQuery;

  if (membersError) {
    return { ok: false, error: membersError.message || "Could not load stall team." };
  }

  for (const row of (members ?? []) as Array<{ user_id?: string | null }>) {
    const uid = normalizeId(row?.user_id);
    if (uid) userIds.add(uid);
  }

  const emails = new Set<string>();
  if (options?.includeEmails && userIds.size > 0) {
    const getUserById = (
      admin as unknown as {
        auth?: {
          admin?: {
            getUserById?: (
              id: string
            ) => Promise<{ data?: { user?: { email?: string | null } | null }; error?: { message?: string } | null }>;
          };
        };
      }
    ).auth?.admin?.getUserById;

    if (typeof getUserById === "function") {
      for (const uid of userIds) {
        try {
          const res = await getUserById.call(admin.auth.admin, uid);
          if (res?.error) {
            return { ok: false, error: res.error.message || "Could not load stall owner email." };
          }
          const email = normalizeSelfBuyEmail(res?.data?.user?.email);
          if (email) emails.add(email);
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Could not load stall owner email.",
          };
        }
      }
    }
  }

  return { ok: true, userIds, emails };
}

export function extractOrderBuyerEmail(address: unknown): string | null {
  if (!address || typeof address !== "object") return null;
  return normalizeSelfBuyEmail((address as { email?: unknown }).email);
}

export function isSelfBoughtStallOrder(
  order: { buyer_user_id?: string | null; address?: unknown },
  identities: { userIds: Iterable<string>; emails: Iterable<string> }
): boolean {
  return isSelfBuyMatch({
    ownerUserIds: identities.userIds,
    ownerEmails: identities.emails,
    buyerUserIds: [order.buyer_user_id],
    buyerEmails: [extractOrderBuyerEmail(order.address)],
  });
}

export type SelfBuyCheckResult =
  | { blocked: false }
  | { blocked: true; status: 403; code: "SELF_BUY_BLOCKED" | "ORDER_NOT_ACCEPTED"; error: string }
  | { blocked: true; status: 503; code: "CHECKOUT_UNAVAILABLE"; error: string };

export async function checkStallSelfBuy(
  admin: SupabaseClient,
  input: {
    storeId: string;
    ownerId?: string | null;
    buyerUserIds?: Iterable<string | null | undefined>;
    signedInEmails?: Iterable<string | null | undefined>;
    buyerEmails?: Iterable<string | null | undefined>;
  }
): Promise<SelfBuyCheckResult> {
  const buyerUserIds = new Set<string>();
  for (const id of input.buyerUserIds ?? []) {
    const clean = normalizeId(id);
    if (clean) buyerUserIds.add(clean);
  }

  const signedInEmails = new Set<string>();
  for (const email of input.signedInEmails ?? []) {
    const clean = normalizeSelfBuyEmail(email);
    if (clean) signedInEmails.add(clean);
  }

  const guestEmails = new Set<string>();
  for (const email of input.buyerEmails ?? []) {
    const clean = normalizeSelfBuyEmail(email);
    if (clean) guestEmails.add(clean);
  }

  if (buyerUserIds.size === 0 && signedInEmails.size === 0 && guestEmails.size === 0) {
    return { blocked: false };
  }

  const cleanOwnerId = normalizeId(input.ownerId);
  if (cleanOwnerId && buyerUserIds.has(cleanOwnerId)) {
    return {
      blocked: true,
      status: 403,
      code: "SELF_BUY_BLOCKED",
      error: STALL_SELF_BUY_ERROR,
    };
  }

  const identities = await loadStallOwnerAndCoOwnerIdentities(
    admin,
    { id: input.storeId, owner_id: cleanOwnerId },
    { includeEmails: signedInEmails.size > 0 || guestEmails.size > 0 }
  );

  if (!identities.ok) {
    console.error("[stall-checkout] Self-buy check failed:", identities.error);
    return {
      blocked: true,
      status: 503,
      code: "CHECKOUT_UNAVAILABLE",
      error: "Could not verify checkout right now. Please try again shortly.",
    };
  }

  // Only reveal "your own stall" when the authenticated account itself matches.
  if (
    isSelfBuyMatch({
      ownerUserIds: identities.userIds,
      ownerEmails: identities.emails,
      buyerUserIds,
      buyerEmails: signedInEmails,
    })
  ) {
    return {
      blocked: true,
      status: 403,
      code: "SELF_BUY_BLOCKED",
      error: STALL_SELF_BUY_ERROR,
    };
  }

  // When only a guest-supplied or offer email matches, return a neutral message so
  // anonymous callers cannot probe whether an email belongs to the stall owner or co-owner.
  if (
    guestEmails.size > 0 &&
    isSelfBuyMatch({
      ownerUserIds: [],
      ownerEmails: identities.emails,
      buyerUserIds: [],
      buyerEmails: guestEmails,
    })
  ) {
    return {
      blocked: true,
      status: 403,
      code: "ORDER_NOT_ACCEPTED",
      error: STALL_SELF_BUY_GUEST_ERROR,
    };
  }

  return { blocked: false };
}
