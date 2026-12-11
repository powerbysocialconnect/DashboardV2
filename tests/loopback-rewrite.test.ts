import test from "node:test";
import assert from "node:assert/strict";
import { loopbackRewriteHost } from "../lib/stores/routing";

test("our own store rewrite coming back through 127.0.0.1 keeps the visitor's host", () => {
  for (const path of ["/store/nexus-test", "/store/nexus-test/product/x", "/store-gate/nexus-test", "/storefront-holding/nexus-test"]) {
    assert.equal(loopbackRewriteHost("localhost:5424", "nexus-test.localhost:5424", path), "nexus-test.localhost:5424", path);
  }
});

test("direct /store/ visits on localhost and real domains still redirect to the store host", () => {
  // A direct visit: Next sets x-forwarded-host to the same host.
  assert.equal(loopbackRewriteHost("localhost:5424", "localhost:5424", "/store/nexus-test"), null);
  assert.equal(loopbackRewriteHost("localhost:5424", null, "/store/nexus-test"), null);
  // Another store's host, other paths and real domains never match.
  assert.equal(loopbackRewriteHost("localhost:5424", "other.localhost:5424", "/store/nexus-test"), null);
  assert.equal(loopbackRewriteHost("localhost:5424", "nexus-test.localhost:5424", "/dashboard/x"), null);
  assert.equal(loopbackRewriteHost("pixeocommerce.com", "shop.localhost", "/store/shop"), null);
  assert.equal(loopbackRewriteHost("www.pixeocommerce.com", "shop.localhost", "/store/shop"), null);
});
