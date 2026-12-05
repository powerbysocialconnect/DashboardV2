import test from "node:test";
import assert from "node:assert/strict";

process.env.STOREFRONT_ACCESS_SECRET =
  "test-secret-key-at-least-32-bytes-long-123456";

import { ACCESS_COOKIE, hashIp, hashStorefrontPassword } from "../lib/storefront/access";
import {
  extractClientIp,
  handleUnlockRequest,
  sanitizeReturnTo,
} from "../lib/storefront/unlockHandler";
import { handleAccessPatch } from "../lib/storefront/accessHandler";
import {
  clearHostResolutionCache,
  resolveStoreGateCached,
  resolveStoreHostCached,
} from "../lib/stores/hostname";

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

test("F1, open-redirect sanitizeReturnTo, fail-closed rate limit, and clearHostResolutionCache by subdomain", async () => {
  // 1. F1: spoofed first XFF does not change IP bucket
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

  // 2. sanitizeReturnTo blocks control chars, backslashes, path-normalized //, and cross-origin redirects
  const originUrl = "https://nyla.pixeocommerce.com/api/storefront/unlock";
  assert.equal(sanitizeReturnTo("/\t/evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("/\r/evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("/\\evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("//evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("/..//evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("/.//evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("/%2e%2e//evil.example", originUrl), "/");
  assert.equal(sanitizeReturnTo("https://evil.example/a", originUrl), "/");
  assert.equal(sanitizeReturnTo("/products/jacket?v=1#top", originUrl), "/products/jacket?v=1#top");

  // 3. Fail-closed rate limit on countRecentFailures / recordAttempt errors
  const pwHash = await hashStorefrontPassword("SecretDrop#2026");
  const baseStore = async () => ({
    id: "store-uuid-1",
    subdomain: "nyla",
    access_mode: "password",
    storefront_password_hash: pwHash,
    storefront_password_version: 2,
  });

  const countErrRes = await handleUnlockRequest(
    new Request(originUrl, {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({ subdomain: "nyla", password: "SecretDrop#2026" }),
    }),
    {
      findStoreBySubdomain: baseStore,
      countRecentFailures: async () => {
        throw new Error("DB down");
      },
      recordAttempt: async () => {},
    }
  );
  assert.equal(countErrRes.status, 503);
  assert.equal(countErrRes.headers.get("set-cookie"), null);

  const recordErrRes = await handleUnlockRequest(
    new Request(originUrl, {
      method: "POST",
      headers: {
        origin: "https://nyla.pixeocommerce.com",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        subdomain: "nyla",
        password: "SecretDrop#2026",
        returnTo: "/\t/evil.example",
      }),
    }),
    {
      findStoreBySubdomain: baseStore,
      countRecentFailures: async () => 0,
      recordAttempt: async () => {
        throw new Error("Insert failed");
      },
    }
  );
  assert.equal(recordErrRes.status, 303);
  assert.equal(
    recordErrRes.headers.get("location"),
    "https://nyla.pixeocommerce.com/?error=rate_limited"
  );
  assert.equal(recordErrRes.headers.get("set-cookie"), null);

  // 4. clearHostResolutionCache(subdomain) evicts full-host and custom-domain entries
  let rpcCalls = 0;
  const mockSupabase = {
    rpc: async (fn: string, params: { p_host: string }) => {
      rpcCalls += 1;
      if (fn === "resolve_store_host") {
        return {
          data: [
            {
              store_id: "store-1",
              subdomain: "nyla",
              public_status: "active",
              primary_domain: "shop.nyla.com",
            },
          ],
          error: null,
        };
      }
      return {
        data: [
          {
            store_id: "store-1",
            subdomain: "nyla",
            effective_state: "password_locked",
            public_notice_copy: null,
            name: "Nyla",
            logo_url: null,
            primary_domain: "shop.nyla.com",
            storefront_password_version: 2,
          },
        ],
        error: null,
      };
    },
  } as unknown as Parameters<typeof resolveStoreHostCached>[0];

  clearHostResolutionCache();
  await resolveStoreHostCached(mockSupabase, "nyla.pixeocommerce.com");
  await resolveStoreGateCached(mockSupabase, "shop.nyla.com");
  assert.equal(rpcCalls, 2);

  // Cached hit
  await resolveStoreHostCached(mockSupabase, "nyla.pixeocommerce.com");
  await resolveStoreGateCached(mockSupabase, "shop.nyla.com");
  assert.equal(rpcCalls, 2);

  // Evict by subdomain only -> both full-host entries must be cleared
  clearHostResolutionCache("nyla");
  await resolveStoreHostCached(mockSupabase, "nyla.pixeocommerce.com");
  await resolveStoreGateCached(mockSupabase, "shop.nyla.com");
  assert.equal(rpcCalls, 4);
});
