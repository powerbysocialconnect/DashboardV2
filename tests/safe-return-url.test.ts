import test, { after } from "node:test";
import assert from "node:assert/strict";

const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
});

const { resolveHostRouting } = await import("../lib/stores/routing");
const { resolveSafeReturnUrl } = await import("../lib/commerce/safeReturnUrl");

const LOCAL = "http://kai-test.localhost:5441";
const store = { subdomain: "kai-test", custom_storefront_url: LOCAL, verified_domains: [] as string[] };

function withEnv<T>(env: { NODE_ENV: string; ROOT?: string }, fn: () => T): T {
  const e = process.env as Record<string, string | undefined>;
  const prev = { n: e.NODE_ENV, r: e.NEXT_PUBLIC_ROOT_DOMAIN };
  e.NODE_ENV = env.NODE_ENV;
  if (env.ROOT === undefined) delete e.NEXT_PUBLIC_ROOT_DOMAIN; else e.NEXT_PUBLIC_ROOT_DOMAIN = env.ROOT;
  try { return fn(); } finally {
    e.NODE_ENV = prev.n;
    if (prev.r === undefined) delete e.NEXT_PUBLIC_ROOT_DOMAIN; else e.NEXT_PUBLIC_ROOT_DOMAIN = prev.r;
  }
}
const ask = (url: string, s = store) =>
  resolveSafeReturnUrl(url, s, "https://fallback.test", "/success", { requireSessionIdPlaceholder: true });

test("local preview address is accepted in a production build when the root domain is localhost", () => {
  withEnv({ NODE_ENV: "production", ROOT: "localhost" }, () => {
    const r = ask(`${LOCAL}/store/kai-test/success`);
    assert.equal(r.rejected, false);
    assert.ok(r.url.startsWith(`${LOCAL}/store/kai-test/success`));
    assert.ok(r.url.includes("{CHECKOUT_SESSION_ID}"));
  });
});

test("the same http address is rejected when the root domain is pixeocommerce.com", () => {
  withEnv({ NODE_ENV: "production", ROOT: "pixeocommerce.com" }, () => {
    assert.equal(ask(`${LOCAL}/success`).rejected, true);
  });
});

test("http on a non-localhost host is rejected even if listed", () => {
  withEnv({ NODE_ENV: "production", ROOT: "localhost" }, () => {
    const s = { ...store, custom_storefront_url: "http://shop.example.com" };
    assert.equal(ask("http://shop.example.com/success", s).rejected, true);
  });
});

test("an unlisted localhost address is rejected", () => {
  withEnv({ NODE_ENV: "production", ROOT: "localhost" }, () => {
    assert.equal(ask("http://other.localhost:5441/success").rejected, true);
    assert.equal(ask("http://localhost:9999/success").rejected, true);
  });
});

test("https behaviour is unchanged in production", () => {
  withEnv({ NODE_ENV: "production", ROOT: "pixeocommerce.com" }, () => {
    const ok = ask("https://kai-test.pixeocommerce.com/success");
    assert.equal(ok.rejected, false);
    assert.equal(ask("https://evil.example.com/success").rejected, true);
  });
});

test("a store's own host routes /success and /cart to the store pages", () => {
  const resolvedHost = { store_id: "s1", subdomain: "kai-test", public_status: "active", primary_domain: null };
  for (const [host, root] of [["kai-test.pixeocommerce.com", "pixeocommerce.com"], ["kai-test.localhost", "localhost"]]) {
    for (const p of ["/success", "/cart"]) {
      const d = resolveHostRouting({ host, pathname: p, rootDomain: root, resolvedHost });
      assert.equal(d.action, "rewrite_store", `${host}${p}`);
    }
  }
});
