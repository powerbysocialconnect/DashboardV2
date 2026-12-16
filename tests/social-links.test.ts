import test from "node:test";
import assert from "node:assert/strict";
import {
  SOCIAL_PLATFORMS,
  applySocialLinks,
  listSocialLinks,
  normaliseSocialUrl,
  socialPayload,
  socialRows,
} from "@/lib/social/links";
import { SOCIAL_ICON_PATHS } from "@/lib/social/icons";

const url = (platform: Parameters<typeof normaliseSocialUrl>[0], input: string) => {
  const r = normaliseSocialUrl(platform, input);
  return r.ok ? r.url : null;
};

test("every network has an icon (email and website use the interface icons)", () => {
  assert.equal(SOCIAL_PLATFORMS.length, 28);
  for (const p of SOCIAL_PLATFORMS) {
    if (p !== "email" && p !== "website") assert.ok(SOCIAL_ICON_PATHS[p]?.length > 20, p);
  }
});

test("handles, numbers and addresses become safe links", () => {
  assert.equal(url("instagram", "@jane.doe"), "https://www.instagram.com/jane.doe");
  assert.equal(url("linkedin", "company/acme"), "https://www.linkedin.com/company/acme");
  assert.equal(url("reddit", "r/plumbing"), "https://www.reddit.com/r/plumbing");
  assert.equal(url("whatsapp", "+44 7700 900123"), "https://wa.me/447700900123");
  assert.equal(url("bluesky", "jane"), "https://bsky.app/profile/jane.bsky.social");
  assert.equal(url("bluesky", "jane.com"), "https://bsky.app/profile/jane.com");
  assert.equal(url("trustpilot", "yourshop.com"), "https://www.trustpilot.com/review/yourshop.com");
  assert.equal(url("email", "hello@shop.co.uk"), "mailto:hello@shop.co.uk");
  assert.equal(url("website", "shop.co.uk"), "https://shop.co.uk/");
  assert.equal(url("google", "https://maps.app.goo.gl/abc"), "https://maps.app.goo.gl/abc");
});

test("bad values are refused with a named error", () => {
  for (const [p, v] of [
    ["instagram", "javascript:alert(1)"],
    ["instagram", "https://evil.com/instagram.com"],
    ["x", "https://x.com.evil.com/a"],
    ["whatsapp", "07700 900123"],
    ["email", "not-an-email"],
    ["email", "a@b.com?body=hi"],
    ["spotify", "myname"],
    ["website", "https://user:pw@shop.com"],
  ] as const) {
    const r = normaliseSocialUrl(p, v);
    assert.equal(r.ok, false, `${p} ${v}`);
  }
});

test("old saved values keep working and untouched ones are not re-checked", () => {
  const old = { twitter: "https://twitter.com/a", facebook: "https://linktr.ee/a", other: "kept" };
  assert.deepEqual(listSocialLinks(old).map((l) => l.platform), ["x", "facebook"]);
  const rows = socialRows(old);
  const body = socialPayload(rows, rows);
  const saved = applySocialLinks(old, body.socialLinks, body.socialOrder);
  assert.ok(saved.ok);
  assert.equal(saved.links.facebook, "https://linktr.ee/a");
  assert.equal(saved.links.other, "kept");
});

test("the owner's order is kept, and removing a network removes it", () => {
  const before = [{ platform: "instagram" as const, value: "https://www.instagram.com/a" }, { platform: "x" as const, value: "https://twitter.com/a" }];
  const after = [{ platform: "linkedin" as const, value: "company/acme" }, before[0]];
  const body = socialPayload(before, after);
  const r = applySocialLinks({ instagram: before[0].value, twitter: before[1].value }, body.socialLinks, body.socialOrder);
  assert.ok(r.ok);
  assert.equal(r.links.twitter, undefined);
  assert.deepEqual(listSocialLinks(r.links).map((l) => l.platform), ["linkedin", "instagram"]);
});

test("a script address already in the database is never rendered", () => {
  assert.deepEqual(listSocialLinks({ website: "javascript:alert(1)", email: "javascript:alert(1)", _order: "email,website" }), []);
});

test("the website field takes any domain, but not an email or a script", () => {
  for (const v of ["pixeo.pl", "kwiaty.de", "studio.io"]) {
    assert.deepEqual(normaliseSocialUrl("website", v), { ok: true, url: `https://${v}/` });
    assert.equal(listSocialLinks({ website: v })[0]?.href, `https://${v}/`);
  }
  for (const v of ["name@pixeo.pl", "javascript:alert(1)", "pixeo", "two words.pl"]) {
    assert.equal(normaliseSocialUrl("website", v).ok, false, v);
  }
});

test("the bracketed 0 in a WhatsApp number is dropped", () => {
  assert.deepEqual(normaliseSocialUrl("whatsapp", "+44 (0) 7700 900123"), { ok: true, url: "https://wa.me/447700900123" });
});

test("saving a whole stored record with one edit leaves mailto and the order alone", () => {
  const stored = { email: "mailto:a@b.com", _order: "email,instagram", instagram: "https://www.instagram.com/a" };
  const r = applySocialLinks(stored, { ...stored, facebook: "facebook.com/a" });
  assert.ok(r.ok);
  assert.equal(r.links.email, stored.email);
  assert.equal(r.links._order, stored._order);
  assert.equal(r.links.facebook, "https://facebook.com/a");
});
