import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { NextRequest, NextResponse } from "next/server";

let methods: string[] = [];
/** What the database says about the password. Null: the migration has not run yet. */
let passwordProven: boolean | null = false;
const token = () =>
  `x.${Buffer.from(JSON.stringify({ session_id: "s1", amr: methods.map((method) => ({ method })) })).toString("base64url")}.x`;
const google = { provider: "google", identity_data: { email: "sam@example.com", email_verified: true } };
const user = { id: "u1", email: "sam@example.com", identities: [] as (typeof google)[] };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => ({ rpc: async () => ({ error: { code: "XX000" } }) }),
    createServerSupabaseClient: async () => ({
      auth: {
        getSession: async () => ({ data: { session: { access_token: token() } } }),
        getUser: async () => ({ data: { user } }),
        signOut: async () => ({ error: null }),
      },
    }),
  },
});

// The real helper uses TypeScript the test runner cannot load.
mock.module("@/lib/stalls/chatHttp", {
  namedExports: {
    reply: (body: unknown) => NextResponse.json(body),
    refuse: (error: string, status = 400) => NextResponse.json({ error }, { status }),
    chatFailure: () => NextResponse.json({}, { status: 500 }),
  },
});

// An account whose email is already proven: only how this session was made differs.
const admin = {
  rpc: async (name: string) => {
    assert.equal(name, "stall_password_proven");
    return passwordProven === null ? { data: null, error: { code: "PGRST202" } } : { data: passwordProven, error: null };
  },
  from(table: string) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({
        data: table === "stall_buyer_accounts" ? { proven_email: user.email } : { full_name: "Sam" },
      }),
    };
    return chain;
  },
};

test("sessionBuyer refuses a password nobody has proven and accepts a code or Google one", async () => {
  const { sessionBuyer } = await import("../lib/stalls/buyer");
  const accepts = async () => (await sessionBuyer(admin as never))?.userId === "u1";
  user.identities = [google];
  for (const refused of [["password"], ["password", "totp"], ["email/signup"], []]) {
    methods = refused;
    assert.equal(await accepts(), false, refused.join());
  }
  for (const accepted of [["otp"], ["oauth"]]) {
    methods = accepted;
    assert.equal(await accepts(), true, accepted.join());
  }
  // A proven email is not enough for a sign-in through some other provider.
  user.identities = [];
  methods = ["oauth"];
  assert.equal(await accepts(), false);
  methods = ["otp"];
  assert.equal(await accepts(), true);
});

test("a password counts once its user has also entered an emailed code", async () => {
  const { sessionBuyer } = await import("../lib/stalls/buyer");
  const accepts = async () => (await sessionBuyer(admin as never))?.userId === "u1";
  user.identities = [];
  passwordProven = true;
  for (const accepted of [["password"], ["password", "totp"]]) {
    methods = accepted;
    assert.equal(await accepts(), true, accepted.join());
  }
  // Confirming a sign-up link says nothing about who chose the password.
  for (const refused of [["email/signup"], ["recovery"], []]) {
    methods = refused;
    assert.equal(await accepts(), false, refused.join());
  }
  passwordProven = null;
  methods = ["password"];
  assert.equal(await accepts(), false);
  passwordProven = false;
});

test("someone signed in without that proof is told which email to confirm, and nobody else is", async () => {
  const { getStallSignIn } = await import("../lib/stalls/buyer");
  const ask = (cookie?: string) =>
    getStallSignIn(admin as never, new NextRequest("http://x.pixeocommerce.com/", { headers: cookie ? { cookie } : {} }), null);
  methods = ["password"];
  assert.deepEqual(await ask("sb-x-auth-token=1"), { buyer: null, confirm: "sam@example.com" });
  // A stall's own domain has no sb- cookie, so it learns nothing before the person taps.
  assert.deepEqual(await ask(), { buyer: null, confirm: null });
});

test("sign-out drops the stall cookie even when ending the session fails", async () => {
  process.env.STALL_CHAT_SECRET = "test-secret-0123456789";
  const { BUYER_COOKIE, buyerCookieValue } = await import("../lib/stalls/buyerTokens");
  const { POST } = await import("@/app/api/stalls/buyer/signout/route");
  const res = await POST(
    new NextRequest("http://shop.example.com/api/stalls/buyer/signout", {
      method: "POST",
      headers: { cookie: `${BUYER_COOKIE}=${buyerCookieValue("u1", "store-a", "s1")}` },
    })
  );
  assert.equal(res.status >= 500, true);
  assert.equal(res.cookies.get(BUYER_COOKIE)?.value, "");
});
