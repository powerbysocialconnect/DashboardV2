import assert from "node:assert/strict";
import { mock, test } from "node:test";

let methods: string[] = [];
const token = () =>
  `x.${Buffer.from(JSON.stringify({ session_id: "s1", amr: methods.map((method) => ({ method })) })).toString("base64url")}.x`;
const user = { id: "u1", email: "sam@example.com", identities: [] };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => null,
    createServerSupabaseClient: async () => ({
      auth: {
        getSession: async () => ({ data: { session: { access_token: token() } } }),
        getUser: async () => ({ data: { user } }),
      },
    }),
  },
});

// An account whose email is already proven: only how this session was made differs.
const admin = {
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

test("sessionBuyer refuses a password-only session and accepts a code or Google one", async () => {
  const { sessionBuyer } = await import("../lib/stalls/buyer");
  for (const refused of [["password"], ["password", "totp"], ["email/signup"], []]) {
    methods = refused;
    assert.equal(await sessionBuyer(admin as never), null, refused.join());
  }
  for (const accepted of [["otp"], ["oauth"]]) {
    methods = accepted;
    assert.equal((await sessionBuyer(admin as never))?.userId, "u1", accepted.join());
  }
});
