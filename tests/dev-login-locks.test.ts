import test from "node:test";
import assert from "node:assert/strict";
import {
  checkDevLoginLocks,
  isLocalHostHeader,
  type DevLoginLockInput,
} from "@/lib/dev-login/locks";

const TEST_URL = "https://cxxejzrxeqydygwxpalz.supabase.co";

function passingInput(overrides: Partial<DevLoginLockInput> = {}): DevLoginLockInput {
  return {
    nodeEnv: "development",
    supabaseUrl: TEST_URL,
    env: { NODE_ENV: "development", NEXT_PUBLIC_SUPABASE_URL: TEST_URL },
    switchValue: "1",
    host: "localhost:5431",
    proxyHeaders: [null, null, null, null],
    ...overrides,
  };
}

test("dev login: every lock passing allows the sign-in", () => {
  const result = checkDevLoginLocks(passingInput());
  assert.equal(result.ok, true);
  assert.deepEqual(result.failed, []);
});

test("dev login lock 1: refuses unless NODE_ENV is development", () => {
  for (const nodeEnv of ["production", "test", undefined]) {
    const result = checkDevLoginLocks(passingInput({ nodeEnv }));
    assert.equal(result.ok, false);
    assert.ok(result.failed.some((m) => m.includes("NODE_ENV")));
  }
});

test("dev login lock 2: refuses any Supabase project other than the TEST project", () => {
  const live = "https://lsfyeemzwegsakcosmxa.supabase.co";
  for (const supabaseUrl of [live, undefined, "", "not a url", "http://cxxejzrxeqydygwxpalz.supabase.co", "https://cxxejzrxeqydygwxpalz.supabase.co.evil.test"]) {
    const result = checkDevLoginLocks(passingInput({ supabaseUrl }));
    assert.equal(result.ok, false, `should refuse ${supabaseUrl}`);
    assert.ok(result.failed.some((m) => m.includes("TEST project")));
  }
});

test("dev login lock 3: refuses when any VERCEL variable is set", () => {
  for (const key of ["VERCEL", "VERCEL_ENV", "VERCEL_URL"]) {
    const result = checkDevLoginLocks(passingInput({ env: { [key]: "1" } }));
    assert.equal(result.ok, false, `should refuse with ${key}`);
    assert.ok(result.failed.some((m) => m.includes("VERCEL")));
  }
});

test("dev login lock 3: an empty VERCEL variable does not count as set", () => {
  const result = checkDevLoginLocks(passingInput({ env: { VERCEL_ENV: "" } }));
  assert.equal(result.ok, true);
});

test("dev login lock 4: refuses a request that is not from this computer", () => {
  for (const host of ["192.168.1.20:5431", "pixeocommerce.com", "example.test", null]) {
    const result = checkDevLoginLocks(passingInput({ host }));
    assert.equal(result.ok, false, `should refuse host ${host}`);
    assert.ok(result.failed.some((m) => m.includes("this computer")));
  }
});

test("dev login lock 4: accepts localhost, 127.0.0.1, IPv6 loopback and store subdomains on localhost", () => {
  for (const host of ["localhost:5431", "127.0.0.1:5431", "[::1]:5431", "northform-test.localhost:5431"]) {
    assert.equal(isLocalHostHeader(host), true, host);
    assert.equal(checkDevLoginLocks(passingInput({ host })).ok, true, host);
  }
});

test("dev login lock 4: refuses a request that came through a proxy or tunnel", () => {
  for (const index of [0, 1, 2, 3]) {
    const proxyHeaders: Array<string | null> = [null, null, null, null];
    proxyHeaders[index] = "203.0.113.7";
    const result = checkDevLoginLocks(passingInput({ proxyHeaders }));
    assert.equal(result.ok, false, `proxy header index ${index}`);
    assert.ok(result.failed.some((m) => m.includes("proxy")));
  }
});

test("dev login lock 4: a proxy header that only names this computer does not block the sign-in", () => {
  const local = [
    "127.0.0.1",
    "127.0.0.1:5431",
    "localhost:5431",
    "::1",
    "[::1]:5431",
    "for=127.0.0.1;host=localhost:5431;proto=http",
    "127.0.0.1, 127.0.0.1",
  ];
  for (const value of local) {
    const proxyHeaders: Array<string | null> = [value, value, value, value];
    assert.equal(checkDevLoginLocks(passingInput({ proxyHeaders })).ok, true, value);
  }
});

test("dev login lock 4: a proxy header that names any other machine blocks the sign-in", () => {
  const remote = ["203.0.113.7", "example.com", "127.0.0.1, 203.0.113.7", "for=203.0.113.7;host=example.com"];
  for (const value of remote) {
    const proxyHeaders: Array<string | null> = [value, null, null, null];
    assert.equal(checkDevLoginLocks(passingInput({ proxyHeaders })).ok, false, value);
  }
});

test("dev login lock 5: refuses unless DEV_LOCAL_LOGIN is set to 1", () => {
  for (const switchValue of [undefined, "", "0", "true", "yes"]) {
    const result = checkDevLoginLocks(passingInput({ switchValue }));
    assert.equal(result.ok, false, `switch ${switchValue}`);
    assert.ok(result.failed.some((m) => m.includes("DEV_LOCAL_LOGIN")));
  }
});

test("dev login: several failing locks are all reported", () => {
  const result = checkDevLoginLocks(
    passingInput({ nodeEnv: "production", switchValue: undefined, env: { VERCEL: "1" } })
  );
  assert.equal(result.ok, false);
  assert.equal(result.failed.length, 3);
});
