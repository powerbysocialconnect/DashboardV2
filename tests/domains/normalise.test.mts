import test from "node:test";
import assert from "node:assert/strict";
import { DomainValidationError, normaliseDomain } from "../../lib/domains/normalise.ts";

test("normaliseDomain promotes bare apex and strips protocol/trailing slash/port", () => {
  assert.deepEqual(normaliseDomain("HTTPS://Brand.com/"), {
    primaryHost: "www.brand.com",
    bareHost: "brand.com",
    isApexPair: true,
  });
  assert.deepEqual(normaliseDomain("brand.com."), {
    primaryHost: "www.brand.com",
    bareHost: "brand.com",
    isApexPair: true,
  });
  assert.deepEqual(normaliseDomain("www.brand.com:443/shop"), {
    primaryHost: "www.brand.com",
    bareHost: "brand.com",
    isApexPair: true,
  });
});

test("normaliseDomain handles IDN and custom subdomains", () => {
  assert.deepEqual(normaliseDomain("shop.brand.com"), {
    primaryHost: "shop.brand.com",
    bareHost: null,
    isApexPair: false,
  });
  const idn = normaliseDomain("bücher.de");
  assert.equal(idn.primaryHost, "www.xn--bcher-kva.de");
  assert.equal(idn.bareHost, "xn--bcher-kva.de");
  assert.equal(idn.isApexPair, true);
});

test("normaliseDomain rejects IPs, localhost, and platform domains", () => {
  assert.throws(() => normaliseDomain("192.168.1.1"), DomainValidationError);
  assert.throws(() => normaliseDomain("localhost:3000"), DomainValidationError);
  assert.throws(() => normaliseDomain("x.pixeocommerce.com"), DomainValidationError);
  assert.throws(() => normaliseDomain("my-app.vercel.app"), DomainValidationError);
  assert.throws(() => normaliseDomain("notadomain"), DomainValidationError);
});

test("normaliseDomain pairs .co.uk roots and www but preserves a named subdomain", () => {
  const pair = { primaryHost: "www.brand.co.uk", bareHost: "brand.co.uk", isApexPair: true };
  assert.deepEqual(normaliseDomain("brand.co.uk"), pair);
  assert.deepEqual(normaliseDomain("www.brand.co.uk"), pair);
  assert.deepEqual(normaliseDomain("shop.brand.co.uk"), {
    primaryHost: "shop.brand.co.uk", bareHost: null, isApexPair: false,
  });
  assert.throws(() => normaliseDomain("co.uk"), DomainValidationError);
});
