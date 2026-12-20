import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest, NextResponse } from "next/server";

const STALL_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const DOMAIN_ID = "44444444-4444-4444-8444-444444444444";
const THREAD_ID = "55555555-5555-4555-8555-555555555555";

let currentUserId = ADMIN_ID;
let currentUserEmail = "admin@pixeocommerce.com";
let currentIsAdmin = true;
let activeSetupRows: Array<Record<string, unknown>> = [
  {
    id: "req-active",
    store_id: STALL_ID,
    owner_id: OWNER_ID,
    status: "in_progress",
    paid_at: "2026-12-20T00:00:00.000Z",
    access_until: "2099-01-01T00:00:00.000Z",
    is_founder_override: false,
    override_by: null,
  },
];
const testState: {
  lastSettingsPatch: Record<string, unknown> | null;
  lastSetupUpdatePatch: Record<string, unknown> | null;
  lastCheckoutParams: Record<string, unknown> | null;
  stripeCreateCalls: number;
  lastIdempotencyKey: string | undefined;
} = {
  lastSettingsPatch: null,
  lastSetupUpdatePatch: null,
  lastCheckoutParams: null,
  stripeCreateCalls: 0,
  lastIdempotencyKey: undefined,
};

function makeQuery(table: string) {
  let updatePatch: Record<string, unknown> | null = null;
  const q: any = {
    select(_cols?: string, opts?: { count?: string; head?: boolean }) {
      if (table === "products" && opts?.head) {
        return {
          eq() {
            return this;
          },
          then(resolve: (v: unknown) => void) {
            resolve({ count: 0, error: null });
          },
        };
      }
      return q;
    },
    eq() {
      return q;
    },
    neq() {
      return q;
    },
    in() {
      return q;
    },
    gt() {
      return q;
    },
    gte() {
      return q;
    },
    order() {
      return q;
    },
    limit() {
      if (table === "stall_setup_requests") {
        return Promise.resolve({ data: activeSetupRows, error: null });
      }
      if (table === "store_admin_actions") {
        return Promise.resolve({ data: [], error: null });
      }
      return Promise.resolve({ data: [], error: null });
    },
    insert(row?: Record<string, unknown>) {
      if (table === "products") {
        return {
          select() {
            return {
              async single() {
                return { data: { id: "prod-new-1", ...(row ?? {}) }, error: null };
              },
            };
          },
        };
      }
      return Promise.resolve({ error: null });
    },
    upsert() {
      return Promise.resolve({ error: null });
    },
    update(patch: Record<string, unknown>) {
      updatePatch = patch;
      if (table === "stores") testState.lastSettingsPatch = patch;
      if (table === "stall_setup_requests") testState.lastSetupUpdatePatch = patch;
      return q;
    },
    async maybeSingle() {
      if (table === "stores") {
        return {
          data: {
            id: STALL_ID,
            owner_id: OWNER_ID,
            name: "Vintage Corner",
            subdomain: "vintage-corner",
            lane: "stall",
            public_status: "published",
            current_plan_name: "Stall Pro",
            branding: {},
            seller_type: "private",
            business_contact: null,
            stall_open: true,
            stall_location: "Bristol",
            stall_bio: "Curated finds",
          },
          error: null,
        };
      }
      if (table === "profiles") {
        return {
          data: {
            id: currentUserId,
            is_admin: currentIsAdmin,
            email: currentUserEmail,
            stripe_customer_id: "cus_test_123",
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    async single() {
      if (table === "stores") {
        return {
          data: {
            id: STALL_ID,
            owner_id: OWNER_ID,
            name: "Vintage Corner",
            subdomain: "vintage-corner",
            lane: "stall",
            public_status: "published",
            current_plan_name: "Stall Pro",
            branding: {},
            seller_type: "private",
            business_contact: null,
            ...(updatePatch ?? {}),
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
  };
  return q;
}

const fakeAdminClient = {
  from(table: string) {
    return makeQuery(table);
  },
  async rpc(fnName: string, params: Record<string, unknown>) {
    if (fnName === "claim_stall_setup_item_slot") {
      const reqId = String(params.p_request_id ?? "");
      const maxItems = Number(params.p_max_items ?? 20);
      const row = activeSetupRows.find((r) => r.id === reqId);
      if (!row) return { data: false, error: null };
      const current = Number(row.items_added_by_admin ?? 0);
      if (current >= maxItems) return { data: false, error: null };
      row.items_added_by_admin = current + 1;
      testState.lastSetupUpdatePatch = { items_added_by_admin: row.items_added_by_admin };
      return { data: true, error: null };
    }
    if (fnName === "release_stall_setup_item_slot") {
      const reqId = String(params.p_request_id ?? "");
      const row = activeSetupRows.find((r) => r.id === reqId);
      if (row) {
        row.items_added_by_admin = Math.max(0, Number(row.items_added_by_admin ?? 0) - 1);
      }
      return { data: null, error: null };
    }
    return { data: null, error: null };
  },
};

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get(name: string) {
        if (name === "pc_admin_edit_store" && currentUserId !== OWNER_ID) {
          return { value: STALL_ID };
        }
        return undefined;
      },
      delete() {},
    }),
  },
});

mock.module("next/cache", {
  namedExports: {
    revalidatePath: () => undefined,
  },
});

mock.module("@/lib/billing/themePlanRequirements.server", {
  namedExports: {
    loadThemeAccessMap: async () => ({}),
    loadThemePlanRequirements: async () => ({}),
  },
});

mock.module("@/lib/themes/applyThemeStarterPages", {
  namedExports: {
    applyThemeStarterPages: async () => undefined,
  },
});

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: currentUserId, email: currentUserEmail } },
          error: null,
        }),
      },
    }),
    createAdminClient: () => fakeAdminClient,
  },
});

mock.module("@/lib/stalls/chatHttp", {
  namedExports: {
    refuse: (error: string, status = 400) => NextResponse.json({ error }, { status }),
    reply: (body: unknown, status = 200) => NextResponse.json(body, { status }),
    readBody: async (req: NextRequest) => req.json().catch(() => ({})),
    chatFailure: (err: unknown) =>
      NextResponse.json({ error: err instanceof Error ? err.message : "Error" }, { status: 500 }),
  },
});

mock.module("../lib/stalls/messaging.ts", {
  namedExports: {
    ChatError: class ChatError extends Error {
      status: number;
      constructor(message: string, status = 400) {
        super(message);
        this.status = status;
      }
    },
    loadChatStall: async () => ({ id: STALL_ID, owner_id: OWNER_ID }),
    loadThread: async () => ({ id: THREAD_ID }),
    sellerThreads: async () => [],
    sellerUnreadCount: async () => 0,
    chatView: async () => ({}),
  },
});

mock.module("../lib/stalls/chatActions.ts", {
  namedExports: {
    runChatAction: async () => undefined,
  },
});

mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      prices: {
        retrieve: async (id: string) => ({
          id,
          active: true,
          type: "one_time",
          unit_amount: 4900,
          currency: "gbp",
        }),
      },
      checkout: {
        sessions: {
          create: async (params: Record<string, unknown>, opts?: { idempotencyKey?: string }) => {
            testState.stripeCreateCalls += 1;
            testState.lastCheckoutParams = params;
            testState.lastIdempotencyKey = opts?.idempotencyKey;
            await new Promise((r) => setTimeout(r, 15));
            return {
              id: `cs_test_${testState.stripeCreateCalls}`,
              url: `https://checkout.stripe.com/c/pay/cs_test_${testState.stripeCreateCalls}`,
            };
          },
        },
      },
    },
  },
});

const settingsRoute = await import("../app/api/dashboard/stores/[id]/stall-settings/route");
const domainsRoute = await import("../app/api/dashboard/stores/[id]/stall-domains/route");
const domainDeleteRoute = await import("../app/api/dashboard/stores/[id]/stall-domains/[domainId]/route");
const domainPrimaryRoute = await import("../app/api/dashboard/stores/[id]/stall-domains/[domainId]/primary/route");
const messagesRoute = await import("../app/api/dashboard/stores/[id]/stall-messages/route");
const messageThreadRoute = await import("../app/api/dashboard/stores/[id]/stall-messages/[threadId]/route");
const connectRoute = await import("../app/api/dashboard/stores/[id]/stall-connect/route");
const billingRoute = await import("../app/api/dashboard/stores/[id]/stall-billing/route");
const disableRoute = await import("../app/api/dashboard/stores/[id]/disable/route");
const ordersRoute = await import("../app/api/dashboard/stores/[id]/stall-orders/route");
const setupServiceRoute = await import("../app/api/dashboard/stores/[id]/stall-setup-service/route");
const stallItemsRoute = await import("../app/api/dashboard/stores/[id]/stall-items/route");
const themeConfigRoute = await import("../app/api/dashboard/stores/[id]/theme-config/route");
const themeDraftRoute = await import("../app/api/dashboard/stores/[id]/theme-config/draft/route");
const themePublishRoute = await import("../app/api/dashboard/stores/[id]/theme-config/publish/route");
const themeAssetsRoute = await import("../app/api/dashboard/stores/[id]/theme-assets/route");
const brandingRoute = await import("../app/api/dashboard/stores/[id]/branding/route");
const brandRoute = await import("../app/api/dashboard/stores/[id]/brand/route");
const storeThemeRoute = await import("../app/api/dashboard/store/theme/route");
const storeSubdomainRoute = await import("../app/api/dashboard/store/subdomain/route");

function jsonReq(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Paid Stall Setup Service — route-level behaviour", () => {
  it("stall-settings PATCH blocks admin from changing subdomain, seller_type, or business_contact, but allows name/bio/location/open", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;
    activeSetupRows = [
      {
        id: "req-active",
        store_id: STALL_ID,
        owner_id: OWNER_ID,
        status: "in_progress",
        paid_at: "2026-12-20T00:00:00.000Z",
        access_until: "2099-01-01T00:00:00.000Z",
        is_founder_override: false,
        override_by: null,
      },
    ];

    for (const blockedBody of [
      { subdomain: "hijacked-link" },
      { seller_type: "trader", business_contact: { business_name: "Test Ltd" } },
      { business_contact: { email: "new@example.com" } },
    ]) {
      const res = await settingsRoute.PATCH(
        jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-settings`, "PATCH", blockedBody),
        { params: Promise.resolve({ id: STALL_ID }) }
      );
      assert.equal(res.status, 403);
    }

    testState.lastSettingsPatch = null;
    const okRes = await settingsRoute.PATCH(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-settings`, "PATCH", {
        name: "Updated Vintage Corner",
        subdomain: "vintage-corner",
        stall_bio: "Hand-picked vintage",
        stall_location: "Bath",
        stall_open: false,
        seller_type: "private",
        business_contact: null,
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(okRes.status, 200);
    const savedPatch = testState.lastSettingsPatch as Record<string, unknown> | null;
    assert.equal(savedPatch?.name, "Updated Vintage Corner");
    assert.equal(savedPatch?.stall_open, false);
    assert.equal(savedPatch?.seller_type, undefined);
    assert.equal(savedPatch?.business_contact, undefined);
  });

  it("stall-domains connect, remove, and primary reject non-owner admin even with active setup access", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;

    const connectRes = await domainsRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-domains`, "POST", { domain: "example.com" }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(connectRes?.status, 403);

    const removeRes = await domainDeleteRoute.DELETE(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-domains/${DOMAIN_ID}`, "DELETE"),
      { params: Promise.resolve({ id: STALL_ID, domainId: DOMAIN_ID }) }
    );
    assert.equal(removeRes?.status, 403);

    const primaryRes = await domainPrimaryRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-domains/${DOMAIN_ID}/primary`, "POST"),
      { params: Promise.resolve({ id: STALL_ID, domainId: DOMAIN_ID }) }
    );
    assert.equal(primaryRes?.status, 403);
  });

  it("stall-messages list, thread view, and reply reject non-owner admin even with active setup access", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;

    const listRes = await messagesRoute.GET(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-messages`, "GET"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(listRes.status, 403);

    const threadGet = await messageThreadRoute.GET(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-messages/${THREAD_ID}`, "GET"),
      { params: Promise.resolve({ id: STALL_ID, threadId: THREAD_ID }) }
    );
    assert.equal(threadGet?.status, 403);

    const threadPost = await messageThreadRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-messages/${THREAD_ID}`, "POST", {
        action: "reply",
        body: "Hello",
      }),
      { params: Promise.resolve({ id: STALL_ID, threadId: THREAD_ID }) }
    );
    assert.equal(threadPost?.status, 403);
  });

  it("owner-only stall routes (connect, billing, disable, orders POST) reject non-owner admin with 403", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;

    const connectGet = await connectRoute.GET(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-connect`, "GET"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(connectGet?.status, 403);

    const connectPost = await connectRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-connect`, "POST", {}),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(connectPost?.status, 403);

    const billingGet = await billingRoute.GET(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-billing`, "GET"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(billingGet?.status, 403);

    const disablePost = await disableRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/disable`, "POST", {}),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(disablePost.status, 403);

    const ordersPost = await ordersRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-orders`, "POST", {
        orderId: "ord-1",
        action: "ship",
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(ordersPost?.status, 403);
  });

  it("refuses admin on stall-settings PATCH when no active setup request exists", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;
    activeSetupRows = [];

    const res = await settingsRoute.PATCH(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-settings`, "PATCH", {
        name: "Should Be Refused",
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(res.status, 403);
  });

  it("POST stall-setup-service coalesces concurrent double-clicks into one Stripe session with an idempotencyKey", async () => {
    const prevPrice = process.env.STRIPE_STALL_SETUP_PRICE;
    process.env.STRIPE_STALL_SETUP_PRICE = "price_test_setup_123";
    try {
      currentUserId = OWNER_ID;
      currentIsAdmin = false;
      activeSetupRows = [];
      testState.stripeCreateCalls = 0;
      testState.lastIdempotencyKey = undefined;

      const [r1, r2] = await Promise.all([
        setupServiceRoute.POST(
          jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-setup-service`, "POST", {
            notes: "Add 5 jackets",
          }),
          { params: Promise.resolve({ id: STALL_ID }) }
        ),
        setupServiceRoute.POST(
          jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-setup-service`, "POST", {
            notes: "Add 5 jackets",
          }),
          { params: Promise.resolve({ id: STALL_ID }) }
        ),
      ]);

      assert.ok(r1);
      assert.ok(r2);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      const j1 = await r1.json();
      const j2 = await r2.json();
      assert.equal(j1.sessionId, j2.sessionId);
      assert.equal(testState.stripeCreateCalls, 1);
      const idempotencyKey = testState.lastIdempotencyKey as string | undefined;
      assert.ok(idempotencyKey?.startsWith(`stall-setup:${STALL_ID}:items:price_test_setup_123:`));
    } finally {
      if (prevPrice === undefined) delete process.env.STRIPE_STALL_SETUP_PRICE;
      else process.env.STRIPE_STALL_SETUP_PRICE = prevPrice;
    }
  });

  it("POST stall-setup-service uses STRIPE_STALL_SETUP_STYLED_PRICE and package metadata for styled package", async () => {
    const prevStyled = process.env.STRIPE_STALL_SETUP_STYLED_PRICE;
    process.env.STRIPE_STALL_SETUP_STYLED_PRICE = "price_test_styled_7000";
    try {
      currentUserId = OWNER_ID;
      currentIsAdmin = false;
      activeSetupRows = [];
      testState.stripeCreateCalls = 0;
      testState.lastCheckoutParams = null;

      const res = await setupServiceRoute.POST(
        jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-setup-service`, "POST", {
          package: "styled",
          notes: "Match warm earth palette",
        }),
        { params: Promise.resolve({ id: STALL_ID }) }
      );
      assert.ok(res);
      assert.equal(res.status, 200);
      const params = testState.lastCheckoutParams as {
        line_items?: Array<{ price?: string }>;
        metadata?: { package?: string };
      } | null;
      assert.equal(params?.line_items?.[0]?.price, "price_test_styled_7000");
      assert.equal(params?.metadata?.package, "styled");
    } finally {
      if (prevStyled === undefined) delete process.env.STRIPE_STALL_SETUP_STYLED_PRICE;
      else process.env.STRIPE_STALL_SETUP_STYLED_PRICE = prevStyled;
    }
  });

  it("package lock: items-only package blocks theme/styling routes with 403, while styled package unlocks them", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;
    activeSetupRows = [
      {
        id: "req-items",
        store_id: STALL_ID,
        owner_id: OWNER_ID,
        status: "in_progress",
        package: "items",
        items_added_by_admin: 0,
        paid_at: "2026-12-20T00:00:00.000Z",
        access_until: "2099-01-01T00:00:00.000Z",
        is_founder_override: false,
        override_by: null,
      },
    ];

    const tcPut = await themeConfigRoute.PUT(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/theme-config`, "PUT", { tokens: {} }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(tcPut.status, 403);

    const draftPut = await themeDraftRoute.PUT(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/theme-config/draft`, "PUT", { tokens: {} }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(draftPut.status, 403);

    const draftDel = await themeDraftRoute.DELETE(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/theme-config/draft`, "DELETE"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(draftDel.status, 403);

    const pubPost = await themePublishRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/theme-config/publish`, "POST", {}),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(pubPost.status, 403);

    const assetPost = await themeAssetsRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/theme-assets`, "POST"),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(assetPost.status, 403);

    const brandPut = await brandingRoute.PUT(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/branding`, "PUT", { colors: {} }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(brandPut.status, 403);

    const brandRoutePut = await brandRoute.PUT(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/brand`, "PUT", { logo_url: "https://cdn.example.com/logo.png" }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(brandRoutePut.status, 403);

    const looksBlocked = await settingsRoute.PATCH(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-settings`, "PATCH", {
        saved_looks: [],
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(looksBlocked.status, 403);

    // Switching to 'styled' unlocks saved_looks on stall-settings.
    activeSetupRows[0].package = "styled";
    const looksAllowed = await settingsRoute.PATCH(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-settings`, "PATCH", {
        saved_looks: [],
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.equal(looksAllowed.status, 200);
  });

  it("store/theme PUT blocks items-only admin with 403 STALL_SETUP_STYLING_LOCKED, allows styled and founder override", async () => {
    const prevFounderIds = process.env.STALL_FOUNDER_USER_IDS;
    process.env.STALL_FOUNDER_USER_IDS = ADMIN_ID;
    try {
      currentUserId = ADMIN_ID;
      currentIsAdmin = true;

      // 1) items package -> 403
      activeSetupRows = [
        {
          id: "req-theme-items",
          store_id: STALL_ID,
          owner_id: OWNER_ID,
          status: "in_progress",
          package: "items",
          items_added_by_admin: 0,
          paid_at: "2026-12-20T00:00:00.000Z",
          access_until: "2099-01-01T00:00:00.000Z",
          is_founder_override: false,
          override_by: null,
        },
      ];
      const blockedRes = await storeThemeRoute.PUT(
        jsonReq("http://localhost/api/dashboard/store/theme", "PUT", {
          storeId: STALL_ID,
          themeCode: "replay-rack",
        })
      );
      assert.equal(blockedRes.status, 403);
      const blockedJson = await blockedRes.json();
      assert.equal(blockedJson.code, "STALL_SETUP_STYLING_LOCKED");

      // 2) styled package -> 200
      activeSetupRows[0].package = "styled";
      const styledRes = await storeThemeRoute.PUT(
        jsonReq("http://localhost/api/dashboard/store/theme", "PUT", {
          storeId: STALL_ID,
          themeCode: "replay-rack",
        })
      );
      assert.equal(styledRes.status, 200);

      // 3) founder override -> 200 even if package is 'items'
      activeSetupRows = [
        {
          id: "req-theme-override",
          store_id: STALL_ID,
          owner_id: OWNER_ID,
          status: "in_progress",
          package: "items",
          items_added_by_admin: 0,
          paid_at: "2026-12-20T00:00:00.000Z",
          access_until: "2099-01-01T00:00:00.000Z",
          is_founder_override: true,
          override_by: ADMIN_ID,
        },
      ];
      const overrideRes = await storeThemeRoute.PUT(
        jsonReq("http://localhost/api/dashboard/store/theme", "PUT", {
          storeId: STALL_ID,
          themeCode: "replay-rack",
        })
      );
      assert.equal(overrideRes.status, 200);

      // Bonus: store/subdomain PUT blocks admin on a stall even with active setup
      const subRes = await storeSubdomainRoute.PUT(
        jsonReq("http://localhost/api/dashboard/store/subdomain", "PUT", {
          storeId: STALL_ID,
          subdomain: "hijacked-stall",
        })
      );
      assert.equal(subRes.status, 403);
    } finally {
      if (prevFounderIds === undefined) delete process.env.STALL_FOUNDER_USER_IDS;
      else process.env.STALL_FOUNDER_USER_IDS = prevFounderIds;
    }
  });

  it("20-item admin cap: blocks admin at 20 items, allows at 19 atomically across parallel POSTs", async () => {
    currentUserId = ADMIN_ID;
    currentIsAdmin = true;
    activeSetupRows = [
      {
        id: "req-cap",
        store_id: STALL_ID,
        owner_id: OWNER_ID,
        status: "in_progress",
        package: "items",
        items_added_by_admin: 20,
        paid_at: "2026-12-20T00:00:00.000Z",
        access_until: "2099-01-01T00:00:00.000Z",
        is_founder_override: false,
        override_by: null,
      },
    ];

    const validItem = {
      name: "Handcrafted Mug",
      price: 18,
      description: "Stoneware mug",
      stock: 1,
      itemType: "physical",
      images: ["https://cdn.example.com/mug.jpg"],
    };

    const cappedRes = await stallItemsRoute.POST(
      jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-items`, "POST", validItem),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.ok(cappedRes);
    assert.equal(cappedRes.status, 403);
    const cappedJson = await cappedRes.json();
    assert.equal(cappedJson.code, "SETUP_ITEM_CAP_REACHED");

    activeSetupRows[0].items_added_by_admin = 19;
    testState.lastSetupUpdatePatch = null;
    const [r1, r2] = await Promise.all([
      stallItemsRoute.POST(
        jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-items`, "POST", validItem),
        { params: Promise.resolve({ id: STALL_ID }) }
      ),
      stallItemsRoute.POST(
        jsonReq(`http://localhost/api/dashboard/stores/${STALL_ID}/stall-items`, "POST", validItem),
        { params: Promise.resolve({ id: STALL_ID }) }
      ),
    ]);
    assert.ok(r1 && r2);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 403]);
    assert.equal(activeSetupRows[0].items_added_by_admin, 20);
  });
});
