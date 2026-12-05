import test from "node:test";
import assert from "node:assert/strict";

process.env.STOREFRONT_ACCESS_SECRET =
  "test-secret-key-at-least-32-bytes-long-123456";

import { ACCESS_COOKIE, hashIp, hashStorefrontPassword } from "../lib/storefront/access";
import { extractClientIp, handleUnlockRequest } from "../lib/storefront/unlockHandler";
import { handleAccessPatch } from "../lib/storefront/accessHandler";
import { getStoresByOwner } from "../lib/stores/getStoreByOwner";

test("POST /api/storefront/unlock handles valid, wrong, rate limit, evil returnTo, and cross-origin", async () => {
  const pwHash = await hashStorefrontPassword("SecretDrop#2026");
  let failureCount = 0;

  const makeDeps = () => ({
    findStoreBySubdomain: async (sub: string) =>
      sub === "nyla"
        ? {
            id: "store-uuid-1",
            subdomain: "nyla",
            access_mode: "password",
            storefront_password_hash: pwHash,
            storefront_password_version: 2,
          }
        : null,
    countRecentFailures: async () => failureCount,
    recordAttempt: async ({ success }: { success: boolean }) => {
      if (!success) failureCount += 1;
    },
  });

  // 1. Correct password -> 303 + Set-Cookie (HttpOnly, Secure, SameSite=Lax, no Domain)
  const okForm = new URLSearchParams({
    subdomain: "nyla",
    password: "SecretDrop#2026",
    returnTo: "/products/jacket",
  });
  const okRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: okForm,
    }),
    makeDeps()
  );
  assert.equal(okRes.status, 303);
  assert.equal(
    okRes.headers.get("location"),
    "https://nyla.pixeocommerce.com/products/jacket"
  );
  const setCookie = okRes.headers.get("set-cookie") || "";
  assert.ok(setCookie.startsWith(`${ACCESS_COOKIE}=`));
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("Secure"));
  assert.ok(setCookie.includes("SameSite=Lax"));
  assert.equal(/Domain=/i.test(setCookie), false);

  // 2. Evil returnTo -> redirects to / (form POST)
  const evilForm = new URLSearchParams({
    subdomain: "nyla",
    password: "SecretDrop#2026",
    returnTo: "https://evil.com",
  });
  const evilRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: evilForm,
    }),
    makeDeps()
  );
  assert.equal(evilRes.status, 303);
  assert.equal(evilRes.headers.get("location"), "https://nyla.pixeocommerce.com/");

  // 2b. Form POST wrong password -> 303 redirect with ?error=incorrect, and rate limit -> 303 ?error=rate_limited
  const badFormRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        subdomain: "nyla",
        password: "wrong-password-123",
        returnTo: "/products/jacket",
      }),
    }),
    {
      ...makeDeps(),
      countRecentFailures: async () => 0,
      recordAttempt: async () => {},
    }
  );
  assert.equal(badFormRes.status, 303);
  assert.equal(
    badFormRes.headers.get("location"),
    "https://nyla.pixeocommerce.com/products/jacket?error=incorrect"
  );

  const rateFormRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        subdomain: "nyla",
        password: "SecretDrop#2026",
        returnTo: "https://evil.com",
      }),
    }),
    {
      ...makeDeps(),
      countRecentFailures: async () => 5,
    }
  );
  assert.equal(rateFormRes.status, 303);
  assert.equal(
    rateFormRes.headers.get("location"),
    "https://nyla.pixeocommerce.com/?error=rate_limited"
  );
  assert.equal(rateFormRes.headers.get("retry-after"), "60");

  // 3. Cross-site Origin -> 403
  const crossRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://evil.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        subdomain: "nyla",
        password: "SecretDrop#2026",
      }),
    }),
    makeDeps()
  );
  assert.equal(crossRes.status, 403);

  // 4. Wrong password -> 401, 6th failure -> 429 with Retry-After
  for (let i = 0; i < 5; i++) {
    const badRes = await handleUnlockRequest(
      new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
        method: "POST",
        headers: {
          origin: "https://nyla.pixeocommerce.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          subdomain: "nyla",
          password: "wrong-password-123",
        }),
      }),
      makeDeps()
    );
    assert.equal(badRes.status, 401);
  }

  const limitedRes = await handleUnlockRequest(
    new Request("https://nyla.pixeocommerce.com/api/storefront/unlock", {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        subdomain: "nyla",
        password: "SecretDrop#2026",
      }),
    }),
    makeDeps()
  );
  assert.equal(limitedRes.status, 429);
  assert.ok(limitedRes.headers.get("retry-after"));
});

test("PATCH /api/dashboard/stores/[id]/access enforces ownership, validation, rotation, and generated hash", async () => {
  const state: { savedPatch: Record<string, unknown> | null; currentVersion: number } = {
    savedPatch: null,
    currentVersion: 1,
  };

  const baseDeps = (userId: string) => ({
    getAuthenticatedUserId: async () => userId,
    findStoreById: async () => ({
      id: "store-1",
      owner_id: "owner-1",
      subdomain: "nyla",
      access_mode: "public",
      storefront_password_hash: null,
      storefront_password_version: state.currentVersion,
      storefront_page: {},
    }),
    isAdminUser: async () => false,
    updateStoreAccess: async (_id: string, patch: Record<string, unknown>) => {
      state.savedPatch = patch;
      state.currentVersion = patch.storefront_password_version as number;
      return { error: null };
    },
    clearHostCache: () => {},
    logAction: async () => {},
  });

  // 1. Non-owner gets 403
  const forbiddenRes = await handleAccessPatch(
    new Request("https://app.pixeocommerce.com/api/dashboard/stores/store-1/access", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "password", generate: true }),
    }),
    "store-1",
    baseDeps("other-user")
  );
  assert.equal(forbiddenRes.status, 403);

  // 2. Switching to password with no password and no generate -> 400
  const missingPwRes = await handleAccessPatch(
    new Request("https://app.pixeocommerce.com/api/dashboard/stores/store-1/access", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "password" }),
    }),
    "store-1",
    baseDeps("owner-1")
  );
  assert.equal(missingPwRes.status, 400);

  // 3. generate: true returns generatedPassword once, bumps version, stores Argon2id hash (never plain text)
  const genRes = await handleAccessPatch(
    new Request("https://app.pixeocommerce.com/api/dashboard/stores/store-1/access", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "password",
        generate: true,
        headline: "VIP Drop",
        message: "Opens Friday",
      }),
    }),
    "store-1",
    baseDeps("owner-1")
  );
  assert.equal(genRes.status, 200);
  const genBody = (await genRes.json()) as {
    ok: boolean;
    mode: string;
    version: number;
    generatedPassword?: string;
  };
  assert.equal(genBody.ok, true);
  assert.equal(genBody.mode, "password");
  assert.equal(genBody.version, 2);
  assert.equal(genBody.generatedPassword?.length, 12);
  assert.ok(state.savedPatch);
  assert.equal(
    typeof state.savedPatch.storefront_password_hash === "string" &&
      (state.savedPatch.storefront_password_hash as string).startsWith("$argon2id$"),
    true
  );
  assert.notEqual(state.savedPatch.storefront_password_hash, genBody.generatedPassword);
});

test("F1 & F6: spoofed first XFF does not change IP bucket, and getStoresByOwner strips hash", async () => {
  const hSpoofA = await hashIp(
    extractClientIp(
      new Headers({
        "x-forwarded-for": "1.1.1.1, 198.51.100.2",
        "x-real-ip": "198.51.100.2",
      })
    )
  );
  const hSpoofB = await hashIp(
    extractClientIp(
      new Headers({
        "x-forwarded-for": "9.9.9.9, 198.51.100.2",
        "x-real-ip": "198.51.100.2",
      })
    )
  );
  assert.equal(hSpoofA, hSpoofB);

  const hFallbackA = await hashIp(
    extractClientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.5" }))
  );
  const hFallbackB = await hashIp(
    extractClientIp(new Headers({ "x-forwarded-for": "8.8.8.8, 203.0.113.5" }))
  );
  assert.equal(hFallbackA, hFallbackB);

  const mockSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [
              {
                id: "store-1",
                subdomain: "nyla",
                storefront_password_hash: "$argon2id$secret",
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as Parameters<typeof getStoresByOwner>[0];

  const stores = await getStoresByOwner(mockSupabase, "owner-1");
  assert.equal(stores.length, 1);
  assert.equal("storefront_password_hash" in stores[0], false);
});
