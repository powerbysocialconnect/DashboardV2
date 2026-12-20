import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  checkDomainAvailability,
  checkDomainPurchaseSupport,
  computeStallDomainPriceGbpMinor,
  getRegistrarDomainPrice,
  buyRegistrarDomain,
  validateRegistrantContact,
  vercelRegistrar,
  RegistrarError,
  type RegistrantContact,
} from "../lib/vercel/registrar";

const VALID_CONTACT: RegistrantContact = {
  firstName: "Ada",
  lastName: "Lovelace",
  email: "ada@example.com",
  phone: "+447700900123",
  address1: "12 St James Square",
  city: "London",
  state: "Greater London",
  zip: "SW1Y 4LB",
  country: "GB",
};

const ORIG_MOCK = process.env.STALL_DOMAIN_MOCK;

afterEach(() => {
  if (ORIG_MOCK === undefined) delete process.env.STALL_DOMAIN_MOCK;
  else process.env.STALL_DOMAIN_MOCK = ORIG_MOCK;
});

describe("vercel registrar helpers", () => {
  it("supports .com, .shop, and .store and rejects .co.uk/.uk with honest guidance", () => {
    assert.deepEqual(checkDomainPurchaseSupport("MyStall.com"), {
      supported: true,
      domain: "mystall.com",
      tld: "com",
    });
    assert.deepEqual(checkDomainPurchaseSupport("https://www.craft.shop/"), {
      supported: true,
      domain: "craft.shop",
      tld: "shop",
    });
    assert.deepEqual(checkDomainPurchaseSupport("goods.store"), {
      supported: true,
      domain: "goods.store",
      tld: "store",
    });

    const coUk = checkDomainPurchaseSupport("mystall.co.uk");
    assert.equal(coUk.supported, false);
    if (!coUk.supported) assert.equal(coUk.code, "UNSUPPORTED_UK_TLD");

    const uk = checkDomainPurchaseSupport("mystall.uk");
    assert.equal(uk.supported, false);
    if (!uk.supported) assert.equal(uk.code, "UNSUPPORTED_UK_TLD");

    const sub = checkDomainPurchaseSupport("shop.mystall.com");
    assert.equal(sub.supported, false);
    if (!sub.supported) assert.equal(sub.code, "INVALID_DOMAIN");
  });

  it("computes dynamic GBP price >= £15 covering renewal cost + margin", () => {
    // .com ($11.90) -> floor is £15 (1500 pence)
    assert.equal(computeStallDomainPriceGbpMinor(11.9), 1500);
    // .shop renewal ($38.39 * 0.82 * 1.15 = £36.20 -> ceil £37 = 3700 pence)
    assert.equal(computeStallDomainPriceGbpMinor(38.39), 3700);
    // .store renewal ($44.00 * 0.82 * 1.15 = £41.49 -> ceil £42 = 4200 pence)
    assert.equal(computeStallDomainPriceGbpMinor(44.0), 4200);
  });

  it("validates registrant contact fields including E.164 phone and ISO country", () => {
    const ok = validateRegistrantContact({ ...VALID_CONTACT, phone: "+44 7700 900123", country: "gb" });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.contact.phone, "+447700900123");
      assert.equal(ok.contact.country, "GB");
    }

    const badPhone = validateRegistrantContact({ ...VALID_CONTACT, phone: "07700900123" });
    assert.equal(badPhone.ok, false);
    if (!badPhone.ok) assert.equal(badPhone.field, "phone");

    const badCountry = validateRegistrantContact({ ...VALID_CONTACT, country: "GBR" });
    assert.equal(badCountry.ok, false);
    if (!badCountry.ok) assert.equal(badCountry.field, "country");

    const badEmail = validateRegistrantContact({ ...VALID_CONTACT, email: "not-an-email" });
    assert.equal(badEmail.ok, false);
    if (!badEmail.ok) assert.equal(badEmail.field, "email");
  });

  it("returns mock availability, price, and purchase without touching live Vercel", async () => {
    process.env.STALL_DOMAIN_MOCK = "1";

    const avail = await checkDomainAvailability("freshstall.com");
    assert.deepEqual(avail, { domain: "freshstall.com", available: true });

    const taken = await checkDomainAvailability("taken-stall.com");
    assert.deepEqual(taken, { domain: "taken-stall.com", available: false });

    const shopPrice = await getRegistrarDomainPrice("freshstall.shop", 1);
    assert.equal(shopPrice.mocked, true);
    assert.equal(shopPrice.ownerPriceGbpMinor, 3700);
    assert.equal(shopPrice.ownerRenewalGbpMinor, 3700);

    const buy = await buyRegistrarDomain({
      domain: "freshstall.com",
      expectedPriceUsd: 11.9,
      contact: VALID_CONTACT,
    });
    assert.equal(buy.mocked, true);
    assert.equal(buy.purchased, true);
    assert.equal(buy.domain, "freshstall.com");
  });

  it("implements Kai's DomainRegistrar interface (vercelRegistrar) in mock mode", async () => {
    process.env.STALL_DOMAIN_MOCK = "1";

    const checked = await vercelRegistrar.check("mybrand.com");
    assert.deepEqual(checked, {
      available: true,
      years: 1,
      purchaseUsd: 11.9,
      renewalUsd: 11.9,
    });

    const taken = await vercelRegistrar.check("mybrand-taken.com");
    assert.equal(taken.available, false);
    assert.equal(taken.purchaseUsd, null);

    const bought = await vercelRegistrar.buy({
      domain: "mybrand.com",
      years: 1,
      autoRenew: true,
      expectedPriceUsd: 11.9,
      contact: VALID_CONTACT,
      idempotencyKey: "ord_123",
    });
    assert.ok(bought.orderRef?.startsWith("mock_mybrand.com_"));
    assert.ok(bought.expiresAt);

    await assert.rejects(
      () =>
        vercelRegistrar.buy({
          domain: "failbuy-test.com",
          years: 1,
          autoRenew: true,
          expectedPriceUsd: 11.9,
          contact: VALID_CONTACT,
        }),
      (err: unknown) => err instanceof RegistrarError && err.code === "unavailable" && err.retryable === false
    );

    await vercelRegistrar.setAutoRenew("mybrand.com", false);
    const st = await vercelRegistrar.status("mybrand-taken.com");
    assert.equal(st.registered, true);
  });
});
