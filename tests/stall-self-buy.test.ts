import { after, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const prevChatSecret = process.env.STALL_CHAT_SECRET;
const prevStripeKey = process.env.STRIPE_SECRET_KEY;
process.env.STALL_CHAT_SECRET ||= "unit-test-secret-unit-test-secret-1234";
process.env.STRIPE_SECRET_KEY ||= "sk_test_mock_not_real";
after(() => {
  if (prevChatSecret === undefined) delete process.env.STALL_CHAT_SECRET;
  else process.env.STALL_CHAT_SECRET = prevChatSecret;
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
});

const STALL = "11111111-1111-4111-8111-111111111111";
const ITEM = "44444444-4444-4444-8444-444444444444";
const THREAD = "66666666-6666-4666-8666-666666666666";
const OFFER = "77777777-7777-4777-8777-777777777777";
const OWNER_ID = "owner-user-1";
const CO_OWNER_ID = "co-owner-user-2";
const REMOVED_CO_OWNER_ID = "removed-co-owner-3";
const BUYER_ID = "normal-buyer-4";

const OWNER_EMAIL = "owner@example.com";
const CO_OWNER_EMAIL = "coowner@example.com";
const BUYER_EMAIL = "buyer@example.com";

const USERS_BY_ID: Record<string, { id: string; email: string }> = {
  [OWNER_ID]: { id: OWNER_ID, email: OWNER_EMAIL },
  [CO_OWNER_ID]: { id: CO_OWNER_ID, email: CO_OWNER_EMAIL },
  [REMOVED_CO_OWNER_ID]: { id: REMOVED_CO_OWNER_ID, email: "former@example.com" },
  [BUYER_ID]: { id: BUYER_ID, email: BUYER_EMAIL },
};

const PRODUCT = {
  id: ITEM,
  name: "Handmade Ceramic Mug",
  price: 20,
  compare_at_price: null,
  category_id: null,
  stock: 5,
  status: "active",
  item_type: "physical",
  one_of_one: false,
  postage_price: 4,
  postage_service: null,
  free_postage: false,
  image_url: "https://img.test/mug.jpg",
  digital_file_path: null,
  product_option_groups: [],
  product_variants: [],
};

const PRO25 = {
  id: "disc-1",
  store_id: STALL,
  code: "PRO25",
  description: null,
  type: "percentage",
  value: 25,
  min_order_amount: 0,
  max_uses: 5,
  uses_count: 0,
  starts_at: null,
  expires_at: null,
  is_active: true,
};

const state = {
  sessionUser: null as { id: string; email: string } | null,
  sessionGetUserError: null as Record<string, unknown> | null,
  sessionGetUserThrows: false,
  stallSessionAliveError: false,
  buyerAccountsReadError: false,
  oauthSessionToken: null as string | null,
  oauthUser: null as Record<string, unknown> | null,
  buyerLockPresent: false,
  lockClearedOnNextCall: false,
  provenBuyerById: {} as Record<string, string>,
  activeCoOwnerIds: [CO_OWNER_ID] as string[],
  discount: null as Record<string, unknown> | null,
  offer: null as Record<string, unknown> | null,
  orderInserted: false,
  offerReserved: false,
  discountReserved: false,
  stripeCreated: false,
  authLookupError: false,
};

function admin() {
  return {
    rpc: async (fn: string) => {
      if (fn === "stall_session_alive") {
        if (state.stallSessionAliveError) return { data: null, error: { message: "db unavailable" } };
        return { data: true, error: null };
      }
      if (fn === "stall_lock_unproven_signins") {
        if (state.lockClearedOnNextCall) {
          state.buyerLockPresent = false;
        }
        return { data: null, error: null };
      }
      return { data: true, error: null };
    },
    auth: {
      admin: {
        getUserById: async (uid: string) => {
          if (state.authLookupError) {
            return { data: { user: null }, error: { message: "auth down" } };
          }
          const user = USERS_BY_ID[uid] ?? null;
          return { data: { user }, error: null };
        },
      },
    },
    from(table: string) {
      let patch: Record<string, unknown> | null = null;
      const eqFilters: Record<string, unknown> = {};
      const inFilters: Record<string, unknown[]> = {};
      const rows = (): unknown => {
        if (table === "products") {
          const wanted = inFilters.id;
          return wanted ? [PRODUCT].filter((p) => wanted.includes(p.id)) : [PRODUCT];
        }
        if (table === "stall_members") {
          return state.activeCoOwnerIds.map((user_id) => ({ user_id }));
        }
        if (table === "stall_offers" && patch?.status === "reserved") {
          state.offerReserved = true;
          return [{ id: OFFER }];
        }
        return [];
      };
      const one = (): unknown => {
        if (table === "stores") {
          return {
            id: STALL,
            owner_id: OWNER_ID,
            name: "Clay & Kiln",
            subdomain: "clay",
            lane: "stall",
            branding: { kind: "stall" },
            current_plan_name: "stall-pro",
            public_status: "published",
            country: "GB",
            currency: "GBP",
            stall_open: true,
            stall_paused: false,
            stall_closed_at: null,
            stripe_account_id: "acct_test",
            stripe_payouts_enabled: true,
            stripe_charges_enabled: true,
            buyer_protection_enabled: true,
            seller_type: "private",
            stall_shipping_config: null,
            unlimited_items: false,
          };
        }
        if (table === "stall_buyer_accounts") {
          const uid = String(eqFilters.user_id ?? "");
          return state.provenBuyerById[uid] ? { proven_email: state.provenBuyerById[uid] } : null;
        }
        if (table === "stall_buyer_locks") {
          return state.buyerLockPresent ? { user_id: String(eqFilters.user_id ?? "") } : null;
        }
        if (table === "profiles") return { full_name: "Test Person" };
        if (table === "stall_discounts") return state.discount;
        if (table === "stall_offers") return state.offer;
        return null;
      };
      const q: any = {
        select: () => q,
        eq: (col: string, val: unknown) => {
          eqFilters[col] = val;
          return q;
        },
        neq: () => q,
        gt: () => q,
        lt: () => q,
        in: (col: string, list: unknown[]) => {
          inFilters[col] = list;
          return q;
        },
        order: () => q,
        limit: () => q,
        delete: () => q,
        update: (p: Record<string, unknown>) => {
          patch = p;
          return q;
        },
        upsert: async () => ({ data: null, error: null }),
        insert(row: Record<string, unknown>) {
          if (table === "orders") state.orderInserted = true;
          if (table === "stall_discount_redemptions") state.discountReserved = true;
          void row;
          return {
            select: () => ({
              single: async () => ({ data: { id: "order-1" }, error: null }),
            }),
            then: (r: (v: unknown) => void) => r({ data: null, error: null }),
          };
        },
        maybeSingle: async () => {
          if (table === "stall_buyer_accounts" && state.buyerAccountsReadError) {
            return { data: null, error: { message: "stall_buyer_accounts unavailable" } };
          }
          return { data: one(), error: null };
        },
        single: async () => ({ data: one(), error: null }),
        then: (r: (v: unknown) => void) => r({ data: rows(), error: null, count: 0 }),
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: {
        getSession: async () => ({
          data: {
            session: state.oauthSessionToken ? { access_token: state.oauthSessionToken } : null,
          },
          error: null,
        }),
        getUser: async (token?: string) => {
          if (token && state.oauthUser) {
            return { data: { user: state.oauthUser }, error: null };
          }
          if (state.sessionGetUserThrows) throw new Error("ECONNREFUSED");
          return { data: { user: state.sessionUser }, error: state.sessionGetUserError };
        },
      },
    }),
    createAdminClient: () => admin(),
  },
});

const mockStripeSessionCreate = async () => {
  state.stripeCreated = true;
  return { id: "cs_test_1", url: "https://checkout.stripe.test/1" };
};

mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      checkout: {
        sessions: {
          create: mockStripeSessionCreate,
        },
      },
    },
  },
});

mock.module("stripe", {
  defaultExport: class MockStripe {
    checkout = { sessions: { create: mockStripeSessionCreate } };
  },
});

const checkout = await import("../app/api/stalls/[subdomain]/checkout/route");
const { BUYER_COOKIE, buyerCookieValue } = await import("../lib/stalls/buyerTokens");
const { chatToken } = await import("../lib/stalls/chatToken");
const { STALL_SELF_BUY_ERROR, STALL_SELF_BUY_GUEST_ERROR, isSelfBuyMatch } = await import("../lib/stalls/selfBuy");

async function postCheckout(
  body: Record<string, unknown>,
  options?: { cookies?: Record<string, string> }
) {
  const cookieHeader = options?.cookies
    ? Object.entries(options.cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join("; ")
    : "";
  const req = new NextRequest("http://localhost:3000/api/stalls/clay/checkout", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    body: JSON.stringify(body),
  });
  const res = await checkout.POST(req, { params: Promise.resolve({ subdomain: "clay" }) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

function assertCleanSelfBuyRefusal(
  res: { status: number; body: Record<string, unknown> },
  expectedMessage: string = STALL_SELF_BUY_ERROR
) {
  assert.equal(res.status, 403);
  const isNeutral = expectedMessage === STALL_SELF_BUY_GUEST_ERROR;
  assert.equal(res.body.code, isNeutral ? "ORDER_NOT_ACCEPTED" : "SELF_BUY_BLOCKED");
  assert.equal(res.body.error, expectedMessage);
  const rawBody = JSON.stringify(res.body);
  const msg = String(res.body.error);
  assert.match(msg, /\bstall\b/i);
  assert.doesNotMatch(rawBody, /@|owner-user|co-owner-user|example\.com/i);
  if (isNeutral) {
    assert.doesNotMatch(rawBody, /SELF_BUY|own stall/i, "neutral guest/offer refusal must not leak SELF_BUY or own stall");
  }
  assert.equal(state.orderInserted, false, "must not insert an order on refusal");
  assert.equal(state.offerReserved, false, "must not reserve an offer on refusal");
  assert.equal(state.discountReserved, false, "must not reserve a discount on refusal");
  assert.equal(state.stripeCreated, false, "must not create a Stripe session on refusal");
}

beforeEach(() => {
  state.sessionUser = null;
  state.sessionGetUserError = null;
  state.sessionGetUserThrows = false;
  state.stallSessionAliveError = false;
  state.buyerAccountsReadError = false;
  state.oauthSessionToken = null;
  state.oauthUser = null;
  state.buyerLockPresent = false;
  state.lockClearedOnNextCall = false;
  state.provenBuyerById = {};
  state.activeCoOwnerIds = [CO_OWNER_ID];
  state.discount = null;
  state.offer = null;
  state.orderInserted = false;
  state.offerReserved = false;
  state.discountReserved = false;
  state.stripeCreated = false;
  state.authLookupError = false;
});

describe("stall checkout self-buying block", () => {
  it("blocks the stall owner signed in by account (dashboard session)", async () => {
    state.sessionUser = { id: OWNER_ID, email: "different-alias@example.com" };
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assertCleanSelfBuyRefusal(res);
  });

  it("blocks the stall owner signed in via stall buyer cookie", async () => {
    state.provenBuyerById[OWNER_ID] = OWNER_EMAIL;
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { [BUYER_COOKIE]: buyerCookieValue(OWNER_ID, STALL, "sess-1") } }
    );
    assertCleanSelfBuyRefusal(res);
  });

  it("blocks an active co-owner signed in by account", async () => {
    state.sessionUser = { id: CO_OWNER_ID, email: "other@example.com" };
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assertCleanSelfBuyRefusal(res);
  });

  it("blocks the owner by email as guest with a neutral message, trimmed and case-insensitively", async () => {
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1 }],
      buyerEmail: "  OWNER@Example.COM  ",
    });
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_GUEST_ERROR);
  });

  it("blocks a co-owner by email as guest with a neutral message, trimmed and case-insensitively", async () => {
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1 }],
      buyerEmail: "  CoOwner@EXAMPLE.com ",
    });
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_GUEST_ERROR);
  });

  it("blocks a discount-code checkout by the owner email with a neutral message and no holds", async () => {
    state.discount = PRO25;
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1 }],
      discountCode: "PRO25",
      buyerEmail: OWNER_EMAIL.toUpperCase(),
    });
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_GUEST_ERROR);
  });

  it("blocks an accepted-offer checkout with a neutral message when the offer email matches owner or co-owner", async () => {
    state.offer = {
      id: OFFER,
      amount_pence: 1500,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      variant_id: null,
      stall_threads: {
        store_id: STALL,
        buyer_email: "  COOWNER@example.com ",
        buyer_name: "Co",
        token_version: 0,
      },
      thread_id: THREAD,
    };
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1, offerToken: chatToken(THREAD, 0) }],
    });
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_GUEST_ERROR);
  });

  it("uses the own-stall message when a signed-in user's account email matches the owner", async () => {
    state.sessionUser = { id: "alt-account-id", email: OWNER_EMAIL.toUpperCase() };
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_ERROR);
  });

  it("allows a normal signed-in buyer to check out and creates the order and Stripe session", async () => {
    state.provenBuyerById[BUYER_ID] = BUYER_EMAIL;
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { [BUYER_COOKIE]: buyerCookieValue(BUYER_ID, STALL, "sess-2") } }
    );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);
  });

  it("allows a normal guest buyer with a non-owner email to check out", async () => {
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1 }],
      buyerEmail: "shopper@example.com",
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);
  });

  it("allows a former (non-active) co-owner to check out", async () => {
    state.sessionUser = { id: REMOVED_CO_OWNER_ID, email: "former@example.com" };
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);
  });

  it("fails closed if owner email lookup errors during an email check", async () => {
    state.authLookupError = true;
    const res = await postCheckout({
      items: [{ productId: ITEM, quantity: 1 }],
      buyerEmail: "someone@example.com",
    });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);
  });

  it("blocks an owner who also has a stall-buyer cookie for a different email", async () => {
    state.provenBuyerById[BUYER_ID] = BUYER_EMAIL;
    state.sessionUser = { id: OWNER_ID, email: OWNER_EMAIL };
    const res = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      {
        cookies: {
          [BUYER_COOKIE]: buyerCookieValue(BUYER_ID, STALL, "sess-buyer"),
          "sb-test-auth-token": "1",
        },
      }
    );
    assertCleanSelfBuyRefusal(res, STALL_SELF_BUY_ERROR);
  });

  it("returns 503 CHECKOUT_UNAVAILABLE on real sign-in lookup errors (auth outage or DB error)", async () => {
    state.sessionGetUserError = { name: "AuthRetryableFetchError", message: "fetch failed", status: 503 };
    const resAuthErr = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assert.equal(resAuthErr.status, 503);
    assert.equal(resAuthErr.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);

    state.sessionGetUserError = null;
    state.stallSessionAliveError = true;
    const resDbErr = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { [BUYER_COOKIE]: buyerCookieValue(BUYER_ID, STALL, "sess-db-down") } }
    );
    assert.equal(resDbErr.status, 503);
    assert.equal(resDbErr.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);

    // DB error on stall_buyer_accounts during stall-cookie lookup also returns 503 (never falls through to guest)
    state.stallSessionAliveError = false;
    state.buyerAccountsReadError = true;
    const resAcctErr = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { [BUYER_COOKIE]: buyerCookieValue(OWNER_ID, STALL, "sess-acct-down") } }
    );
    assert.equal(resAcctErr.status, 503);
    assert.equal(resAcctErr.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);

    // 401 "Invalid API key" (not a known stale-session error code/name) returns 503 CHECKOUT_UNAVAILABLE
    state.buyerAccountsReadError = false;
    state.sessionGetUserError = { name: "AuthApiError", message: "Invalid API key", status: 401 };
    const resBadKey = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assert.equal(resBadKey.status, 503);
    assert.equal(resBadKey.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);
  });

  it("allows a shopper with a known stale/expired/missing sb- session error to check out as a guest", async () => {
    state.sessionGetUserError = { name: "AuthApiError", message: "JWT expired", status: 401, code: "session_expired" };
    const resExpired = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "expired" } }
    );
    assert.equal(resExpired.status, 200, JSON.stringify(resExpired.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);

    state.orderInserted = false;
    state.stripeCreated = false;
    state.sessionGetUserError = { name: "AuthSessionMissingError", message: "Auth session missing!", status: 400 };
    const resMissing = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "stale" } }
    );
    assert.equal(resMissing.status, 200, JSON.stringify(resMissing.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);

    state.orderInserted = false;
    state.stripeCreated = false;
    state.sessionGetUserError = { name: "AuthInvalidJwtError", message: "Token signature is invalid", status: 400 };
    const resInvalidJwt = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "bad" } }
    );
    assert.equal(resInvalidJwt.status, 200, JSON.stringify(resInvalidJwt.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);
  });

  it("returns 503 while buyer account is waiting to be locked, and succeeds on retry once lock clears", async () => {
    const payload = Buffer.from(
      JSON.stringify({ session_id: "sess-oauth-1", amr: [{ method: "oauth" }] })
    ).toString("base64url");
    state.oauthSessionToken = `hdr.${payload}.sig`;
    state.oauthUser = {
      id: BUYER_ID,
      email: BUYER_EMAIL,
      created_at: new Date().toISOString(),
      identities: [{ provider: "google", identity_data: { email_verified: true, email: BUYER_EMAIL } }],
    };
    state.buyerLockPresent = true;
    state.lockClearedOnNextCall = false;

    const first = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assert.equal(first.status, 503);
    assert.equal(first.body.code, "CHECKOUT_UNAVAILABLE");
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);

    // Retry: stall_lock_unproven_signins deletes the lock row so proveBuyer succeeds
    state.lockClearedOnNextCall = true;
    const retry = await postCheckout(
      { items: [{ productId: ITEM, quantity: 1 }] },
      { cookies: { "sb-test-auth-token": "1" } }
    );
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(state.orderInserted, true);
    assert.equal(state.stripeCreated, true);
  });

  it("returns the exact same response for a made-up product ID whether or not buyerEmail matches the owner", async () => {
    const fakeItem = { productId: "99999999-9999-4999-8999-999999999999", quantity: 1 };
    const withOwnerEmail = await postCheckout({ items: [fakeItem], buyerEmail: OWNER_EMAIL });
    const withStrangerEmail = await postCheckout({ items: [fakeItem], buyerEmail: "stranger@example.com" });
    assert.equal(withOwnerEmail.status, 400);
    assert.equal(withStrangerEmail.status, 400);
    assert.deepEqual(withOwnerEmail.body, withStrangerEmail.body);
    assert.equal(state.orderInserted, false);
    assert.equal(state.stripeCreated, false);
  });

  it("isSelfBuyMatch compares trimmed case-insensitive emails and exact IDs", () => {
    assert.equal(
      isSelfBuyMatch({
        ownerUserIds: ["u1"],
        ownerEmails: [" Owner@Example.com "],
        buyerUserIds: ["u2"],
        buyerEmails: ["owner@example.com"],
      }),
      true
    );
    assert.equal(
      isSelfBuyMatch({
        ownerUserIds: ["u1"],
        ownerEmails: ["owner@example.com"],
        buyerUserIds: ["u2"],
        buyerEmails: ["buyer@example.com"],
      }),
      false
    );
  });
});
