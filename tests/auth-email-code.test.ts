import assert from "node:assert/strict";
import { after, beforeEach, mock, test } from "node:test";
import { NextRequest, NextResponse } from "next/server";

const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
});

/** Every call that matters, in order. */
let calls: string[] = [];
let limited: string | null = null;
let codeAt = 0;
let method = "otp";
let sendError: { code: string } | null = null;
let verifyOk = true;
let lockFails = false;
let existing: Record<string, unknown> | null = null;
const user = { id: "u1", email: "sam@example.com", created_at: new Date().toISOString(), identities: [] };
const token = (amr: unknown[]) =>
  `x.${Buffer.from(JSON.stringify({ session_id: "s1", amr })).toString("base64url")}.x`;
const session = () => ({ user, access_token: token([{ method, timestamp: codeAt }]) });

const auth = {
  getSession: async () => ({ data: { session: codeAt ? session() : null } }),
  getUser: async () => ({ data: { user } }),
  signInWithOtp: async (input: unknown) => (calls.push(`send ${JSON.stringify(input)}`), { error: sendError }),
  verifyOtp: async () => {
    calls.push("verify");
    return verifyOk ? { data: { user, session: session() }, error: null } : { data: {}, error: { code: "otp_expired" } };
  },
  updateUser: async () => (calls.push("password set"), { error: null }),
  signOut: async () => (calls.push("signed out"), { error: null }),
};
const admin = {
  rpc: async (name: string) => {
    calls.push(name);
    return { data: null, error: lockFails && name === "stall_lock_unproven_signins" ? { code: "XX000" } : null };
  },
  from(table: string) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: table === "stall_buyer_accounts" ? existing : null, error: null }),
      update: () => chain,
      upsert: async (row: Record<string, unknown>) => (calls.push(`account ${row.created_as_buyer}`), { error: null }),
    };
    return chain;
  },
};
mock.module("@supabase/supabase-js", { namedExports: { createClient: () => ({ auth }) } });
mock.module("@/lib/supabase/server", {
  namedExports: { createAdminClient: () => admin, createServerSupabaseClient: async () => ({ auth }) },
});
// The real helper uses TypeScript the test runner cannot load.
mock.module("@/lib/stalls/chatHttp", {
  namedExports: {
    digest: (value: string) => value,
    ipLimited: async (_: unknown, __: unknown, scope: string) => limited === scope,
    overLimit: async (_: unknown, key: string) => limited === key,
    readBody: async (request: Request) => request.json(),
    reply: (body: unknown, status = 200) => NextResponse.json(body, { status }),
    refuse: (error: string, status = 400) => NextResponse.json({ error }, { status }),
    chatFailure: () => NextResponse.json({ error: "failed" }, { status: 500 }),
  },
});
let later: Array<() => Promise<void>> = [];
const next = await import("next/server");
mock.module("next/server", {
  namedExports: { NextRequest: next.NextRequest, NextResponse: next.NextResponse, after: (fn: () => Promise<void>) => later.push(fn) },
});

const post = async (route: "email-code" | "email-code/verify" | "new-password", body: unknown, headers: Record<string, string> = {}) => {
  const { POST } =
    route === "email-code"
      ? await import("../app/api/auth/email-code/route")
      : route === "new-password"
        ? await import("../app/api/auth/new-password/route")
        : await import("../app/api/auth/email-code/verify/route");
  const host = headers.host ?? "dashboard.pixeocommerce.com";
  const res = await POST(
    new NextRequest(`https://${host}/api/auth/${route}`, { method: "POST", body: JSON.stringify(body), headers: { host, ...headers } })
  );
  return { status: res.status, body: await res.json() };
};
const now = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  calls = [];
  later = [];
  limited = null;
  codeAt = 0;
  method = "otp";
  sendError = null;
  verifyOk = true;
  lockFails = false;
  existing = null;
});

test("asking for a code never makes an account and answers the same for every email", async () => {
  const answers = [];
  for (const error of [null, { code: "otp_disabled" }, { code: "over_email_send_rate_limit" }]) {
    sendError = error;
    const before = calls.length;
    answers.push(await post("email-code", { email: "Sam@Example.com" }));
    // Answered before anything is sent, so the time taken gives nothing away either.
    assert.equal(calls.length, before);
    await later.pop()!();
    assert.match(calls.at(-1)!, /"shouldCreateUser":false/);
  }
  for (const answer of answers) assert.deepEqual(answer, { status: 200, body: { ok: true } });
});

test("codes are limited per address and per email, together with the stall sign-in", async () => {
  for (const key of ["buyer-code", "buyer-code:sam@example.com"]) {
    limited = key;
    assert.equal((await post("email-code", { email: "sam@example.com" })).status, 429);
  }
  for (const key of ["buyer-verify", "buyer-verify:sam@example.com"]) {
    limited = key;
    assert.equal((await post("email-code/verify", { email: "sam@example.com", code: "123456" })).status, 429);
  }
  assert.deepEqual(calls, []);
  assert.equal(later.length, 0);
});

test("other sites and stall domains cannot use the sign-in routes", async () => {
  for (const headers of [{ origin: "https://evil.example" }, { host: "stall.example.com" }] as Record<string, string>[]) {
    for (const route of ["email-code", "email-code/verify", "new-password"] as const) {
      assert.equal((await post(route, { email: "sam@example.com", code: "123456", password: "long-enough" }, headers)).status, 403);
    }
  }
  assert.deepEqual(calls, []);
});

test("a code locks a planted password before it signs anyone in, and does not call a seller a buyer", async () => {
  assert.equal((await post("email-code/verify", { email: "sam@example.com", code: "123 456" })).status, 200);
  assert.deepEqual(calls, [
    "stall_mark_unproven",
    "verify",
    "stall_lock_unproven_signins",
    "account false",
    "stall_link_buyer",
  ]);
  calls = [];
  lockFails = true;
  assert.equal((await post("email-code/verify", { email: "sam@example.com", code: "123456" })).status, 500);
  assert.equal(calls.at(-1), "signed out");
});

test("a wrong code and an unknown email read the same", async () => {
  verifyOk = false;
  const wrong = await post("email-code/verify", { email: "sam@example.com", code: "123456" });
  assert.equal(wrong.status, 400);
  assert.deepEqual(await post("email-code/verify", { email: "nobody@example.com", code: "123456" }), wrong);
});

test("a new password needs a code entered in the last 15 minutes, not just a sign-in", async () => {
  const set = () => post("new-password", { password: "long-enough" });
  assert.equal((await set()).status, 403); // Signed out.
  method = "password";
  codeAt = now();
  assert.equal((await set()).body.expired, true);
  method = "otp";
  codeAt = now() - 16 * 60;
  assert.equal((await set()).body.expired, true);
  assert.deepEqual(calls, []);
  codeAt = now() - 60;
  assert.equal((await post("new-password", { password: "short" })).status, 400);
  assert.equal((await set()).status, 200);
  // The password chosen here also counts on stalls.
  assert.deepEqual(calls, ["password set", "stall_prove_password"]);
});

test("the way back after a new password only leads inside PixeoCommerce", async () => {
  const { buildLoginPath, buildNewPasswordPath } = await import("../lib/auth/callbackNext");
  assert.equal(buildNewPasswordPath("/dashboard/orders?a=1"), "/login/new-password?next=%2Fdashboard%2Forders%3Fa%3D1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/login?x", null]) {
    assert.equal(buildNewPasswordPath(bad), "/login/new-password");
    assert.equal(buildLoginPath(bad), "/login");
  }
});
