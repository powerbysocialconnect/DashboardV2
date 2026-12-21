import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_DOMAIN_ALLOWED_ORIGIN,
  PublicDomainCheckError,
  publicDomainCorsHeaders,
  publicDomainRateOk,
  runPublicDomainCheck,
} from "@/lib/stalls/publicDomainCheck";

test("runPublicDomainCheck returns available, taken, unconfirmed and exact stall prices", async () => {
  const out = await runPublicDomainCheck("mybrand", async (domain) => {
    if (domain.endsWith(".com")) return "taken";
    if (domain.endsWith(".co.uk")) return "available";
    return "unconfirmed";
  });

  assert.equal(out.query, "mybrand");
  assert.equal(out.results.length, 5);

  const byTld = new Map(out.results.map((r) => [r.tld, r]));
  assert.equal(byTld.get("com")?.status, "taken");
  assert.equal(byTld.get("com")?.priceGbp, 23);
  assert.equal(byTld.get("co.uk")?.status, "available");
  assert.equal(byTld.get("co.uk")?.priceGbp, 15);
  assert.equal(byTld.get("uk")?.status, "unconfirmed");
  assert.equal(byTld.get("uk")?.priceGbp, 15);
  assert.equal(byTld.get("shop")?.status, "unconfirmed");
  assert.equal(byTld.get("shop")?.priceGbp, 55);
  assert.equal(byTld.get("store")?.status, "unconfirmed");
  assert.equal(byTld.get("store")?.priceGbp, 50);
  // Unconfirmed must never be reported as available.
  assert.notEqual(byTld.get("uk")?.status, "available");
});

test("runPublicDomainCheck rejects empty, too-long, invalid, and unsupported-TLD input", async () => {
  const probe = async () => "available" as const;
  for (const bad of ["", "   ", "a".repeat(81), "bad domain!", "foo--bar", "-leading", "mybrand.xyz"]) {
    await assert.rejects(
      () => runPublicDomainCheck(bad, probe),
      (err: unknown) => err instanceof PublicDomainCheckError && err.status === 400
    );
  }
});

test("publicDomainRateOk enforces per-IP limit and resets after the window", () => {
  const store = new Map<string, number[]>();
  const t0 = 1_000_000;
  for (let i = 0; i < 20; i++) {
    assert.equal(publicDomainRateOk("203.0.113.10", t0 + i * 100, store), true);
  }
  assert.equal(publicDomainRateOk("203.0.113.10", t0 + 3000, store), false);
  // A different IP is unaffected.
  assert.equal(publicDomainRateOk("203.0.113.11", t0 + 3000, store), true);
  // After the 10-minute window passes, the first IP can search again.
  assert.equal(publicDomainRateOk("203.0.113.10", t0 + 10 * 60_000 + 5000, store), true);
});

test("publicDomainCorsHeaders only echoes www.pixeocommerce.com", () => {
  assert.equal(
    publicDomainCorsHeaders(PUBLIC_DOMAIN_ALLOWED_ORIGIN)["Access-Control-Allow-Origin"],
    PUBLIC_DOMAIN_ALLOWED_ORIGIN
  );
  assert.equal(publicDomainCorsHeaders("https://evil.example")["Access-Control-Allow-Origin"], undefined);
  assert.equal(publicDomainCorsHeaders(null)["Access-Control-Allow-Origin"], undefined);
});
