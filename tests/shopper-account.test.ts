import test from "node:test";
import assert from "node:assert/strict";
import { shopperAccountLink } from "../lib/themes/shopperAccount";
import { getAllThemes } from "../lib/themes/registry";
import { getThemeLane } from "../lib/billing/plans";

const getStoreLink = (path: string) => `/s/demo${path}`;
const link = (header: Record<string, unknown>, extra: { isSiteMode?: boolean; linkKey?: string } = {}) =>
  shopperAccountLink(header, { getStoreLink, currentHost: "localhost:5495", ...extra });

test("an untouched header opens the buyer account", () => {
  assert.deepEqual(link({}), { href: "http://localhost:5495/buying", label: "My account" });
});

test("switched off and website mode show nothing", () => {
  assert.equal(link({ showAccount: false, accountLink: "/pages/login" }), null);
  assert.equal(link({ showAccount: true }, { isSiteMode: true }), null);
});

test("the owner's saved link and label win", () => {
  assert.deepEqual(link({ accountLink: "/pages/members", accountLabel: "Members" }), {
    href: "/s/demo/pages/members",
    label: "Members",
  });
  assert.equal(link({ accountLink: "https://example.com/me" })?.href, "https://example.com/me");
  assert.equal(link({ accountUrl: "/pages/a" }, { linkKey: "accountUrl" })?.href, "/s/demo/pages/a");
});

test("the dead old default and unsafe links fall back to the buyer account", () => {
  for (const accountLink of ["/orders", "javascript:alert(1)", "  "]) {
    assert.equal(link({ accountLink })?.href, "http://localhost:5495/buying");
  }
});

test("account settings are offered by shopping themes only", () => {
  for (const theme of getAllThemes()) {
    const header = theme.editableSections.find((section) => section.type === "header");
    const offers = !!header?.fields.some((field) => field.key === "showAccount");
    const shopping = getThemeLane(theme.code, theme.websiteOnly, theme.stallOnly) === "store";
    assert.equal(offers, shopping, theme.code);
  }
});
