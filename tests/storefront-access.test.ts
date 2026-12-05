import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.STOREFRONT_ACCESS_SECRET =
  "test-secret-key-at-least-32-bytes-long-123456";

import {
  ACCESS_COOKIE,
  accessCookieHeader,
  generateStorefrontPassword,
  hashIp,
  hashStorefrontPassword,
  signAccessToken,
  validateNewStorefrontPassword,
  verifyAccessToken,
  verifyStorefrontPassword,
} from "../lib/storefront/access";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  isPasswordProtected,
  isStorePubliclyAccessible,
} from "../lib/stores/storeState";

test("signAccessToken and verifyAccessToken lifecycle", async () => {
  const now = 1_700_000_000;
  const token = await signAccessToken({
    storeId: "store-1",
    version: 3,
    ttlSeconds: 3600,
    now,
  });

  assert.equal(
    await verifyAccessToken(token, { storeId: "store-1", version: 3, now: now + 60 }),
    true
  );

  // Tampered HMAC (flip first char so used bits always change)
  const parts = token.split(".");
  const firstChar = parts[5][0];
  const flipped = firstChar === "A" ? "B" : "A";
  const tampered = [...parts.slice(0, 5), flipped + parts[5].slice(1)].join(".");
  assert.equal(
    await verifyAccessToken(tampered, { storeId: "store-1", version: 3, now: now + 60 }),
    false
  );

  // Wrong storeId
  assert.equal(
    await verifyAccessToken(token, { storeId: "store-2", version: 3, now: now + 60 }),
    false
  );

  // Old version
  assert.equal(
    await verifyAccessToken(token, { storeId: "store-1", version: 4, now: now + 60 }),
    false
  );

  // Expired
  assert.equal(
    await verifyAccessToken(token, { storeId: "store-1", version: 3, now: now + 3600 }),
    false
  );

  // v2 prefix
  const v2 = token.replace(/^v1\./, "v2.");
  assert.equal(
    await verifyAccessToken(v2, { storeId: "store-1", version: 3, now: now + 60 }),
    false
  );
});

test("password validation, generation, and Argon2id hashing", async () => {
  assert.ok(validateNewStorefrontPassword("short"));
  assert.ok(validateNewStorefrontPassword("password123"));
  assert.equal(validateNewStorefrontPassword("DropAccess#2026"), null);

  const generated = generateStorefrontPassword();
  assert.equal(generated.length, 12);
  assert.equal(validateNewStorefrontPassword(generated), null);

  const hashed = await hashStorefrontPassword(generated);
  assert.ok(hashed.startsWith("$argon2id$"));
  assert.equal(await verifyStorefrontPassword(hashed, generated), true);
  assert.equal(await verifyStorefrontPassword(hashed, "wrong-password-123"), false);
});

test("cookie header and salted hashIp", async () => {
  const cookie = accessCookieHeader("tok123", 604800);
  assert.ok(cookie.startsWith(`${ACCESS_COOKIE}=tok123`));
  assert.ok(cookie.includes("HttpOnly"));
  assert.ok(cookie.includes("Secure"));
  assert.ok(cookie.includes("SameSite=Lax"));
  assert.equal(/Domain=/i.test(cookie), false);

  const h1 = await hashIp("203.0.113.10");
  const h2 = await hashIp("203.0.113.11");
  assert.equal(h1.length, 64);
  assert.notEqual(h1, h2);
  assert.equal(h1.includes("203.0.113"), false);
});

test("getEffectiveState precedence matches D3", () => {
  assert.equal(
    getEffectiveState({
      public_status: "trashed",
      billing_status: "suspended",
      is_disabled: true,
      access_mode: "password",
    }),
    "trashed"
  );

  assert.equal(
    getEffectiveState({
      public_status: "active",
      billing_status: "suspended",
      is_disabled: true,
      access_mode: "password",
    }),
    "suspended_unpaid"
  );

  assert.equal(
    getEffectiveState({
      public_status: "active",
      billing_status: "active",
      is_disabled: true,
      access_mode: "password",
    }),
    "disabled"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "active",
      is_disabled: false,
      access_mode: "password",
    }),
    "paused_full"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_checkout",
      billing_status: "active",
      is_disabled: false,
      access_mode: "password",
    }),
    "password_locked"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_checkout",
      billing_status: "active",
      is_disabled: false,
      access_mode: "public",
    }),
    "paused_checkout"
  );

  assert.equal(
    getEffectiveState({
      public_status: "active",
      billing_status: "active",
      is_disabled: false,
      access_mode: "public",
    }),
    "active"
  );

  assert.equal(isPasswordProtected({ access_mode: "password" }), true);
  assert.equal(isPasswordProtected({ access_mode: "public" }), false);
  assert.equal(isStorePubliclyAccessible("password_locked"), false);
  assert.deepEqual(canStoreAcceptCheckout({ access_mode: "password" }), {
    allowed: false,
    state: "password_locked",
  });
});

test("billing, cron, and publish files never write access_mode", () => {
  const root = process.cwd();
  const targets = [
    "app/api/admin/billing",
    "app/api/cron",
    "lib/billing",
    "lib/stores/publishStore.ts",
  ];

  const files: string[] = [];
  function collect(targetPath: string) {
    if (!fs.existsSync(targetPath)) return;
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) {
      files.push(targetPath);
    } else if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(targetPath)) {
        collect(path.join(targetPath, entry));
      }
    }
  }

  for (const rel of targets) {
    collect(path.join(root, rel));
  }

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      content.includes("access_mode"),
      false,
      `${file} should never reference or write access_mode`
    );
  }
});
