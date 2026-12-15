import assert from "node:assert/strict";
import test from "node:test";
import { normalizePlanName } from "../lib/plans/normalizePlanName";

test("normalizes stored Vision Forms plan names and canonical slugs", () => {
  assert.equal(normalizePlanName("🚀 Launch Store (Free Plan)").slug, "launch");
  assert.equal(normalizePlanName("Premium").slug, "premium");
  assert.deepEqual(normalizePlanName("  Starter Site  "), { slug: "starter-site", label: "Starter Site" });
  assert.equal(normalizePlanName("maintenance-site").slug, "maintenance-site");

  const forms = ["💎 Premium Store", "Premium Store", "Premium Store", "Premuim Store", "Starter Site", "🚀 Launch Store (Free Plan)"];
  const premium = forms.map(normalizePlanName).filter(({ slug }) => slug === "premium");
  assert.equal(premium.length, 4);
  assert.ok(premium.every(({ label }) => label === "Premium Store"));
});

test("displays cleaned unknown names without assigning them a plan", () => {
  assert.deepEqual(normalizePlanName("🚀  Early Access (Free Plan)"), { slug: null, label: "Early Access" });
  assert.deepEqual(normalizePlanName(null), { slug: null, label: "—" });
});

test("the Pro Website plan reads the same from its old saved name, its new name and its slug", () => {
  for (const raw of ["Pro Site", "Pro Website", "pro-site"]) {
    assert.deepEqual(normalizePlanName(raw), { slug: "pro-site", label: "Pro Website" });
  }
});
