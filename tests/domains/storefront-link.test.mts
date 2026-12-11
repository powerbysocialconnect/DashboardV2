import test from "node:test";
import assert from "node:assert/strict";
import { buildStorefrontUrl } from "../../lib/stores/routing.ts";

test("local dashboard opens a store at <subdomain>.localhost:<port>", () => {
  assert.equal(
    buildStorefrontUrl({ subdomain: "glowing-test", currentHost: "localhost:5423" }),
    "http://glowing-test.localhost:5423"
  );
  assert.equal(
    buildStorefrontUrl({ subdomain: "glowing-test", currentHost: "127.0.0.1:5423" }),
    "http://glowing-test.localhost:5423"
  );
  // A custom domain saved on a test store never wins on a local server.
  assert.equal(
    buildStorefrontUrl({ subdomain: "glowing-test", customDomain: "shop.example.com", currentHost: "localhost:5423" }),
    "http://glowing-test.localhost:5423"
  );
  assert.equal(
    buildStorefrontUrl({ subdomain: "glowing-test", currentHost: "localhost" }),
    "http://glowing-test.localhost"
  );
});

test("production keeps custom domain first, then <subdomain>.pixeocommerce.com", () => {
  assert.equal(
    buildStorefrontUrl({ subdomain: "aura", customDomain: "www.aura.com", currentHost: "dashboard.pixeocommerce.com" }),
    "https://www.aura.com"
  );
  assert.equal(
    buildStorefrontUrl({ subdomain: "aura", customDomain: "https://www.aura.com/", currentHost: "dashboard.pixeocommerce.com" }),
    "https://www.aura.com"
  );
  assert.equal(
    buildStorefrontUrl({ subdomain: "aura", currentHost: "dashboard.pixeocommerce.com" }),
    "https://aura.pixeocommerce.com"
  );
  assert.equal(buildStorefrontUrl({ subdomain: "aura" }), "https://aura.pixeocommerce.com");
  assert.equal(buildStorefrontUrl({ subdomain: null, customDomain: null, currentHost: "localhost:5423" }), null);
});
