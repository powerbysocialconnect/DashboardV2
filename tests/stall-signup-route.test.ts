import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLoginRedirectSearch,
  buildOAuthCallbackUrl,
  describeStallSetupNext,
  resolvePostLoginPath,
  sanitizeCallbackNextPath,
} from "@/lib/auth/callbackNext";
import { getStallSetupThemes } from "@/lib/stalls/setupThemes";
import { isCustomStallTheme } from "@/lib/stalls/themeShop";
import { canUseTheme, STALL_THEME_CODES } from "@/lib/billing/plans";
import { getAllThemes } from "@/lib/themes/registry";

test("buildLoginRedirectSearch preserves stall setup path and plan, leaves bare /dashboard clean", () => {
  assert.equal(
    buildLoginRedirectSearch("/dashboard/stall/setup", "?plan=basic"),
    "?next=%2Fdashboard%2Fstall%2Fsetup%3Fplan%3Dbasic"
  );
  assert.equal(
    buildLoginRedirectSearch("/dashboard/stall/setup", "?plan=plus"),
    "?next=%2Fdashboard%2Fstall%2Fsetup%3Fplan%3Dplus"
  );
  assert.equal(
    buildLoginRedirectSearch("/dashboard/stall/setup", "?plan=pro"),
    "?next=%2Fdashboard%2Fstall%2Fsetup%3Fplan%3Dpro"
  );
  assert.equal(buildLoginRedirectSearch("/dashboard", ""), "");
  assert.equal(buildLoginRedirectSearch("/admin/stores/123", ""), "?next=%2Fadmin%2Fstores%2F123");
  assert.equal(buildLoginRedirectSearch("//evil.com", ""), "");
});

test("resolvePostLoginPath honours safe next paths and rejects open redirects or auth loops", () => {
  assert.equal(
    resolvePostLoginPath("/dashboard/stall/setup?plan=basic", { isAdmin: false }),
    "/dashboard/stall/setup?plan=basic"
  );
  assert.equal(resolvePostLoginPath(null, { isAdmin: false }), "/dashboard");
  assert.equal(resolvePostLoginPath(null, { isAdmin: true }), null);
  assert.equal(
    resolvePostLoginPath("/dashboard/stall/setup?plan=pro", { isAdmin: true }),
    "/dashboard/stall/setup?plan=pro"
  );

  for (const bad of [
    "https://evil.com/dashboard/stall/setup",
    "//evil.com/dashboard",
    "/\\evil.com",
    "/login",
    "/login?next=/dashboard",
    "/auth/callback?code=abc",
    "javascript:alert(1)",
    "/dashboard\nSet-Cookie: a=1",
  ]) {
    assert.equal(resolvePostLoginPath(bad, { isAdmin: false }), "/dashboard", `non-admin bad next: ${bad}`);
    assert.equal(resolvePostLoginPath(bad, { isAdmin: true }), null, `admin bad next: ${bad}`);
  }
});

test("buildOAuthCallbackUrl passes safe next to /auth/callback and strips bad next", () => {
  const origin = "https://dashboard.pixeocommerce.com";
  assert.equal(
    buildOAuthCallbackUrl(origin, "/dashboard/stall/setup?plan=plus"),
    `${origin}/auth/callback?next=%2Fdashboard%2Fstall%2Fsetup%3Fplan%3Dplus`
  );
  assert.equal(buildOAuthCallbackUrl(origin, "https://evil.com"), `${origin}/auth/callback`);
  assert.equal(buildOAuthCallbackUrl(origin, "/login"), `${origin}/auth/callback`);
  assert.equal(buildOAuthCallbackUrl(origin, null), `${origin}/auth/callback`);
});

test("describeStallSetupNext detects stall setup destinations and sanitizes plan param", () => {
  assert.deepEqual(describeStallSetupNext("/dashboard/stall/setup?plan=basic"), {
    isStallSetup: true,
    plan: "basic",
  });
  assert.deepEqual(describeStallSetupNext("/dashboard/stall/setup?plan=plus"), {
    isStallSetup: true,
    plan: "plus",
  });
  assert.deepEqual(describeStallSetupNext("/dashboard/stall/setup?plan=pro"), {
    isStallSetup: true,
    plan: "pro",
  });
  assert.deepEqual(describeStallSetupNext("/dashboard/stall/setup?plan=evil"), {
    isStallSetup: true,
    plan: "basic",
  });
  assert.deepEqual(describeStallSetupNext("/dashboard/billing?plan=pro"), {
    isStallSetup: false,
    plan: null,
  });
  assert.deepEqual(describeStallSetupNext("https://evil.com/dashboard/stall/setup?plan=pro"), {
    isStallSetup: false,
    plan: null,
  });
});

test("sanitizeCallbackNextPath continues to reject bad paths", () => {
  assert.equal(sanitizeCallbackNextPath("//evil.com"), null);
  assert.equal(sanitizeCallbackNextPath("https://evil.com"), null);
  assert.equal(sanitizeCallbackNextPath("/dashboard/stall/setup?plan=basic"), "/dashboard/stall/setup?plan=basic");
});

test("getStallSetupThemes derives from theme registry and canUseTheme, keeping Basic-only selectable for non-admins", () => {
  const releasedStallThemes = getAllThemes().filter(
    (t) => (t.stallOnly === true || STALL_THEME_CODES.has(t.code)) && !isCustomStallTheme(t.code)
  );
  const basicAllowedCodes = releasedStallThemes
    .filter((t) => canUseTheme("stall-basic", t.code))
    .map((t) => t.code)
    .sort();
  const plusAllowedCodes = releasedStallThemes
    .filter((t) => canUseTheme("stall-plus", t.code))
    .map((t) => t.code)
    .sort();
  const proAllowedCodes = releasedStallThemes
    .filter((t) => canUseTheme("stall-pro", t.code))
    .map((t) => t.code)
    .sort();

  assert.ok(basicAllowedCodes.length > 2, "expected more than the old 2 hard-coded starter themes");

  const basicList = getStallSetupThemes("basic");
  assert.deepEqual(basicList.map((t) => t.code).sort(), basicAllowedCodes);
  assert.ok(basicList.every((t) => t.selectable));
  assert.equal(basicList[0]?.code, "replay-rack");

  // Null/bad plan behaves like basic
  assert.deepEqual(getStallSetupThemes(null).map((t) => t.code), basicList.map((t) => t.code));

  // Plus shows all Plus-allowed themes, but only Basic starter themes are selectable for non-admins
  const plusList = getStallSetupThemes("plus");
  assert.deepEqual(plusList.map((t) => t.code).sort(), plusAllowedCodes);
  assert.deepEqual(
    plusList.filter((t) => t.selectable).map((t) => t.code).sort(),
    basicAllowedCodes
  );
  assert.ok(
    plusList.filter((t) => !t.selectable).every((t) => Boolean(t.lockedReason)),
    "locked Plus themes must explain why they cannot be selected yet"
  );

  // Pro shows all Pro-allowed themes, but only Basic starter themes are selectable for non-admins
  const proList = getStallSetupThemes("pro");
  assert.deepEqual(proList.map((t) => t.code).sort(), proAllowedCodes);
  assert.deepEqual(
    proList.filter((t) => t.selectable).map((t) => t.code).sort(),
    basicAllowedCodes
  );

  // Admins can pick any theme allowed by the chosen plan
  const adminProList = getStallSetupThemes("pro", { isAdmin: true });
  assert.ok(adminProList.every((t) => t.selectable));
});
