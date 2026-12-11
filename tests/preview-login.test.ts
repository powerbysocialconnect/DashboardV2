import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  LIVE_PROJECT_REF,
  TEST_PROJECT_REF,
  buildLocalMagicLinkCallbackUrl,
  loadPreviewLoginEnv,
  parsePreviewLoginArgs,
  validatePreviewSupabaseUrl,
} from "../scripts/preview-login-lib";
import {
  canAcceptMagicLinkTokenHash,
  sanitizeCallbackNextPath,
} from "../lib/auth/callbackNext";

function withTempDir(fn: (dir: string) => void): void {
  const dir = mkdtempSync(path.join(os.tmpdir(), "preview-login-test-"));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("loadPreviewLoginEnv refuses missing .env.preview.local", () => {
  withTempDir((dir) => {
    assert.throws(
      () => loadPreviewLoginEnv(dir),
      /Missing \.env\.preview\.local/
    );
  });
});

test("loadPreviewLoginEnv refuses live project ref in .env.preview.local", () => {
  withTempDir((dir) => {
    writeFileSync(
      path.join(dir, ".env.preview.local"),
      [
        `NEXT_PUBLIC_SUPABASE_URL=https://${LIVE_PROJECT_REF}.supabase.co`,
        "SUPABASE_SERVICE_ROLE_KEY=test-service-key",
      ].join("\n")
    );
    assert.throws(
      () => loadPreviewLoginEnv(dir),
      /REFUSING TO RUN/
    );
  });
});

test("validatePreviewSupabaseUrl refuses spoofed URL containing test ref in query", () => {
  assert.throws(
    () => validatePreviewSupabaseUrl(`https://evil.example/?ref=${TEST_PROJECT_REF}`),
    /REFUSING TO RUN/
  );
  assert.throws(
    () => validatePreviewSupabaseUrl(""),
    /REFUSING TO RUN/
  );
});

test("loadPreviewLoginEnv refuses missing SUPABASE_SERVICE_ROLE_KEY", () => {
  withTempDir((dir) => {
    writeFileSync(
      path.join(dir, ".env.preview.local"),
      `NEXT_PUBLIC_SUPABASE_URL=https://${TEST_PROJECT_REF}.supabase.co\n`
    );
    assert.throws(
      () => loadPreviewLoginEnv(dir),
      /Missing SUPABASE_SERVICE_ROLE_KEY/
    );
  });
});

test("loadPreviewLoginEnv refuses when .env.local references live project", () => {
  withTempDir((dir) => {
    writeFileSync(
      path.join(dir, ".env.preview.local"),
      [
        `NEXT_PUBLIC_SUPABASE_URL=https://${TEST_PROJECT_REF}.supabase.co`,
        "SUPABASE_SERVICE_ROLE_KEY=test-service-key",
      ].join("\n")
    );
    writeFileSync(
      path.join(dir, ".env.local"),
      `NEXT_PUBLIC_SUPABASE_URL=https://${LIVE_PROJECT_REF}.supabase.co\n`
    );
    assert.throws(
      () => loadPreviewLoginEnv(dir),
      /\.env\.local references the live project/
    );
  });
});

test("loadPreviewLoginEnv accepts valid TEST project ref", () => {
  withTempDir((dir) => {
    writeFileSync(
      path.join(dir, ".env.preview.local"),
      [
        `NEXT_PUBLIC_SUPABASE_URL=https://${TEST_PROJECT_REF}.supabase.co/`,
        "SUPABASE_SERVICE_ROLE_KEY=test-service-key",
      ].join("\n")
    );
    const loaded = loadPreviewLoginEnv(dir);
    assert.equal(loaded.supabaseUrl, `https://${TEST_PROJECT_REF}.supabase.co`);
    assert.equal(loaded.serviceRoleKey, "test-service-key");
  });
});

test("parsePreviewLoginArgs parses defaults, --port, and --to safely", () => {
  assert.deepEqual(parsePreviewLoginArgs([]), { port: 3000, to: "/dashboard" });
  assert.deepEqual(parsePreviewLoginArgs(["--port", "5420", "--to", "/admin"]), {
    port: 5420,
    to: "/admin",
  });
  assert.deepEqual(parsePreviewLoginArgs(["--port=5427", "--to=/dashboard/theme"]), {
    port: 5427,
    to: "/dashboard/theme",
  });
  assert.throws(() => parsePreviewLoginArgs(["--port", "abc"]), /Invalid --port/);
  assert.throws(() => parsePreviewLoginArgs(["--to", "//evil.com"]), /Invalid --to/);
  assert.throws(() => parsePreviewLoginArgs(["--to", "https://evil.com"]), /Invalid --to/);
});

test("sanitizeCallbackNextPath blocks open redirects and keeps relative paths", () => {
  assert.equal(sanitizeCallbackNextPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeCallbackNextPath("/admin"), "/admin");
  assert.equal(
    sanitizeCallbackNextPath("/dashboard/theme?tab=sections"),
    "/dashboard/theme?tab=sections"
  );
  assert.equal(sanitizeCallbackNextPath("//evil.com"), null);
  assert.equal(sanitizeCallbackNextPath("/\\evil.com"), null);
  assert.equal(sanitizeCallbackNextPath("https://evil.com/dashboard"), null);
  assert.equal(sanitizeCallbackNextPath(""), null);
});

test("buildLocalMagicLinkCallbackUrl constructs local /auth/callback URL", () => {
  const url = new URL(
    buildLocalMagicLinkCallbackUrl(5427, "tok_hash_example", "/admin")
  );
  assert.equal(url.origin, "http://localhost:5427");
  assert.equal(url.pathname, "/auth/callback");
  assert.equal(url.searchParams.get("token_hash"), "tok_hash_example");
  assert.equal(url.searchParams.get("type"), "magiclink");
  assert.equal(url.searchParams.get("next"), "/admin");
});

test("canAcceptMagicLinkTokenHash allows only TEST Supabase host and type=magiclink", () => {
  const testUrl = `https://${TEST_PROJECT_REF}.supabase.co`;
  const liveUrl = `https://${LIVE_PROJECT_REF}.supabase.co`;

  assert.equal(canAcceptMagicLinkTokenHash(testUrl, "magiclink"), true);
  assert.equal(canAcceptMagicLinkTokenHash(`${testUrl}/`, "magiclink"), true);

  // Reject live project, spoofed hosts, HTTP, and missing URLs
  assert.equal(canAcceptMagicLinkTokenHash(liveUrl, "magiclink"), false);
  assert.equal(
    canAcceptMagicLinkTokenHash(`http://${TEST_PROJECT_REF}.supabase.co`, "magiclink"),
    false
  );
  assert.equal(
    canAcceptMagicLinkTokenHash(`https://evil.example/?ref=${TEST_PROJECT_REF}`, "magiclink"),
    false
  );
  assert.equal(canAcceptMagicLinkTokenHash("", "magiclink"), false);
  assert.equal(canAcceptMagicLinkTokenHash(undefined, "magiclink"), false);

  // Reject every OTP type other than magiclink
  for (const otherType of ["email", "signup", "recovery", "invite", "email_change", "", null]) {
    assert.equal(canAcceptMagicLinkTokenHash(testUrl, otherType), false);
  }
});
