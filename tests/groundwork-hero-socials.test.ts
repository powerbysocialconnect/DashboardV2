import test from "node:test";
import assert from "node:assert/strict";
import theme from "@/themes/groundwork/definition";
import { resolveSocialLinks } from "@/themes/groundwork/socials";

const hero = (theme.editableSections as any[]).find((s) => s.id === "hero");
const field = (key: string) => hero.fields.find((f: any) => f.key === key);

test("Hero part has Instagram and LinkedIn link fields with the fallback help text", () => {
  for (const [key, label] of [["instagramUrl", "Instagram link"], ["linkedinUrl", "LinkedIn link"]]) {
    const f = field(key);
    assert.ok(f, key);
    assert.equal(f.type, "url");
    assert.equal(f.label, label);
    assert.match(f.helpText, /Footer links, then the website's social links/);
  }
});

test("portrait buttons: Hero link wins, then Footer link, then the website's saved links", () => {
  const saved = { instagram: "https://instagram.com/saved", linkedin: "https://linkedin.com/in/saved" };
  const footer = { instagram: "https://instagram.com/footer", linkedin: "https://linkedin.com/in/footer" };
  const h = { instagram: "https://instagram.com/hero", linkedin: "" };
  const urls = (r: ReturnType<typeof resolveSocialLinks>) => Object.fromEntries(r.map((s) => [s.key, s.url]));
  assert.deepEqual(urls(resolveSocialLinks({ hero: h, footer, saved })), { instagram: "https://instagram.com/hero", linkedin: "https://linkedin.com/in/footer" });
  assert.deepEqual(urls(resolveSocialLinks({ hero: {}, footer: { instagram: " ", linkedin: "" }, saved })), saved);
  assert.deepEqual(urls(resolveSocialLinks({ hero: {}, footer, saved: null })), footer);
});

test("a link set only in the Footer fills the portrait buttons too", () => {
  const r = resolveSocialLinks({ hero: { instagram: "", linkedin: "" }, footer: { instagram: "https://instagram.com/f" }, saved: {} });
  assert.deepEqual(r.map((s) => s.key), ["instagram"]);
});

test("live website hides buttons with no http link; the editor preview keeps them", () => {
  assert.deepEqual(resolveSocialLinks({ hero: {}, footer: {}, saved: {} }), []);
  assert.deepEqual(resolveSocialLinks({ hero: { instagram: "javascript:alert(1)", linkedin: "instagram.com/x" } }), []);
  assert.deepEqual(resolveSocialLinks({ hero: {}, footer: {}, saved: {}, isPreview: true }).map((s) => s.key), ["instagram", "linkedin"]);
});

test("a bad Hero link falls through to a valid Footer or saved link", () => {
  const urls = (r: ReturnType<typeof resolveSocialLinks>) => Object.fromEntries(r.map((s) => [s.key, s.url]));
  const bad = { instagram: "instagram.com/x", linkedin: "javascript:alert(1)" };
  assert.deepEqual(urls(resolveSocialLinks({ hero: bad, footer: { instagram: "https://instagram.com/f" }, saved: { linkedin: "https://linkedin.com/in/s" } })), { instagram: "https://instagram.com/f", linkedin: "https://linkedin.com/in/s" });
  assert.deepEqual(resolveSocialLinks({ hero: bad, footer: {}, saved: {} }), []);
  assert.equal(resolveSocialLinks({ hero: bad, footer: {}, saved: {}, isPreview: true }).length, 2);
  assert.equal(resolveSocialLinks({ hero: { instagram: "http:/x" }, footer: { instagram: "https://i.com/f" } })[0].url, "https://i.com/f");
});

test("Hero and Footer social link fields show social placeholders, not the shop link hint", () => {
  for (const id of ["hero", "footer"]) {
    const s = (theme.editableSections as any[]).find((x) => x.id === id);
    const get = (key: string) => s.fields.find((f: any) => f.key === key);
    assert.equal(get("instagramUrl").placeholder, "Paste your Instagram link, e.g. https://instagram.com/yourname");
    assert.equal(get("linkedinUrl").placeholder, "Paste your LinkedIn link, e.g. https://linkedin.com/in/yourname");
  }
});
