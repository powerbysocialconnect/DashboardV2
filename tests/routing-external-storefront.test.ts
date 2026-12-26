import test, { after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
});

const repoRoot = path.resolve(import.meta.dirname, "..");

const loaderSource = `
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = ${JSON.stringify(repoRoot)};

function resolveTsFile(basePath) {
  for (const ext of ["", ".ts", ".tsx", ".mts", ".js", ".mjs"]) {
    const candidate = basePath + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
    return nextResolve(specifier + ".js", context);
  }
  if (specifier.startsWith("@/")) {
    const resolved = resolveTsFile(path.join(repoRoot, specifier.slice(2)));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const parentPath = context.parentURL ? new URL(context.parentURL).pathname : repoRoot;
    const dir = path.dirname(decodeURIComponent(parentPath).replace(/^\\/([A-Za-z]:)/, "$1"));
    const resolved = resolveTsFile(path.resolve(dir, specifier));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`, pathToFileURL(import.meta.filename));

const { NextRequest, NextResponse } = await import("next/server");
const { externalStorefrontTarget, resolveHostRouting } = await import("../lib/stores/routing");
const { runProxy } = await import("../proxy");

type ProxyDeps = Parameters<typeof runProxy>[1];

const ROOT = "pixeocommerce.com";

test("externalStorefrontTarget handles Driptonia subdomain, path/query preservation, and Core path mapping", () => {
  assert.equal(
    externalStorefrontTarget({
      host: "driptonia.pixeocommerce.com",
      pathname: "/",
      search: "",
      rootDomain: ROOT,
      customStorefrontUrl: "https://shop.driptonia.com",
      effectiveState: "active",
    }),
    "https://shop.driptonia.com/"
  );

  assert.equal(
    externalStorefrontTarget({
      host: "driptonia.pixeocommerce.com",
      pathname: "/product/123",
      search: "?ref=ig",
      rootDomain: ROOT,
      customStorefrontUrl: "https://shop.driptonia.com",
      effectiveState: "active",
    }),
    "https://shop.driptonia.com/product/123?ref=ig"
  );

  assert.equal(
    externalStorefrontTarget({
      host: "driptonia.pixeocommerce.com",
      pathname: "/collections/all",
      search: "",
      rootDomain: ROOT,
      customStorefrontUrl: "https://shop.driptonia.com",
      effectiveState: "active",
    }),
    "https://shop.driptonia.com/shop"
  );

  assert.equal(
    externalStorefrontTarget({
      host: "driptonia.pixeocommerce.com",
      pathname: "/cart",
      search: "",
      rootDomain: ROOT,
      customStorefrontUrl: "https://shop.driptonia.com",
      effectiveState: "active",
    }),
    "https://shop.driptonia.com/shop"
  );

  assert.equal(
    externalStorefrontTarget({
      host: "driptonia.pixeocommerce.com",
      pathname: "/checkout",
      search: "",
      rootDomain: ROOT,
      customStorefrontUrl: "https://shop.driptonia.com",
      effectiveState: "active",
    }),
    "https://shop.driptonia.com/shop"
  );
});

test("externalStorefrontTarget keeps API, orders, success, robots, preview, loops, invalid URLs, and non-active states on subdomain", () => {
  const base = {
    host: "driptonia.pixeocommerce.com",
    search: "",
    rootDomain: ROOT,
    customStorefrontUrl: "https://shop.driptonia.com",
    effectiveState: "active",
  };

  for (const pathname of ["/api/headless/stores/x", "/orders/abc", "/success", "/robots.txt", "/sitemap.xml", "/store-gate/driptonia"]) {
    assert.equal(externalStorefrontTarget({ ...base, pathname }), null, pathname);
  }

  assert.equal(externalStorefrontTarget({ ...base, pathname: "/success", search: "?session_id=1" }), null);
  assert.equal(externalStorefrontTarget({ ...base, host: "shop.driptonia.com", pathname: "/" }), null);
  assert.equal(externalStorefrontTarget({ ...base, pathname: "/", customStorefrontUrl: "https://other.pixeocommerce.com" }), null);
  assert.equal(externalStorefrontTarget({ ...base, pathname: "/", customStorefrontUrl: "http://shop.driptonia.com" }), null);
  assert.equal(externalStorefrontTarget({ ...base, pathname: "/", customStorefrontUrl: "not-a-url" }), null);
  assert.equal(externalStorefrontTarget({ ...base, pathname: "/", search: "?pixeo_preview=theme" }), null);

  for (const effectiveState of ["password_locked", "paused_full", "paused_checkout", "trashed", "disabled"]) {
    assert.equal(externalStorefrontTarget({ ...base, pathname: "/", effectiveState }), null, effectiveState);
  }
});

test("resolveHostRouting keeps primary_domain 308 and plain subdomain rewrite unchanged", () => {
  const primaryDecision = resolveHostRouting({
    host: "mystore.pixeocommerce.com",
    pathname: "/shop",
    rootDomain: ROOT,
    resolvedHost: {
      store_id: "s1",
      subdomain: "mystore",
      public_status: "active",
      primary_domain: "www.mystore.com",
      custom_storefront_url: null,
      effective_state: "active",
    },
  });
  assert.deepEqual(primaryDecision, {
    action: "redirect_primary",
    targetHost: "www.mystore.com",
    status: 308,
  });

  const plainDecision = resolveHostRouting({
    host: "plain.pixeocommerce.com",
    pathname: "/shop",
    rootDomain: ROOT,
    resolvedHost: {
      store_id: "s2",
      subdomain: "plain",
      public_status: "active",
      primary_domain: null,
      custom_storefront_url: null,
      effective_state: "active",
    },
  });
  assert.deepEqual(plainDecision, {
    action: "rewrite_store",
    subdomain: "plain",
    publicStatus: "active",
    isCustomDomain: false,
  });
});

test("runProxy redirects headless subdomain with 307 + no-store and leaves control-plane/plain stores untouched", async () => {
  const deps: ProxyDeps = {
    resolveGate: async (cleanHost) => {
      if (cleanHost === "driptonia.pixeocommerce.com") {
        return {
          store_id: "4bc18a65-32c9-4008-922a-9b0c9a390797",
          subdomain: "driptonia",
          effective_state: "active",
          public_notice_copy: null,
          primary_domain: null,
          storefront_password_version: 1,
          custom_storefront_url: "https://shop.driptonia.com",
        };
      }
      if (cleanHost === "plain.pixeocommerce.com") {
        return {
          store_id: "store-plain",
          subdomain: "plain",
          effective_state: "active",
          public_notice_copy: null,
          primary_domain: null,
          storefront_password_version: 1,
          custom_storefront_url: null,
        };
      }
      return null;
    },
    verifyToken: async () => false,
    updateSessionFn: async () => NextResponse.next(),
    findOfflineStoreFn: async () => null,
  };

  const headlessReq = new NextRequest("https://driptonia.pixeocommerce.com/shop?x=1", {
    headers: { host: "driptonia.pixeocommerce.com" },
  });
  const headlessRes = await runProxy(headlessReq, deps);
  assert.equal(headlessRes.status, 307);
  assert.equal(headlessRes.headers.get("location"), "https://shop.driptonia.com/shop?x=1");
  assert.equal(headlessRes.headers.get("cache-control"), "no-store");

  const plainReq = new NextRequest("https://plain.pixeocommerce.com/shop", {
    headers: { host: "plain.pixeocommerce.com" },
  });
  const plainRes = await runProxy(plainReq, deps);
  assert.equal(plainRes.status, 200);
  assert.equal(plainRes.headers.get("x-store-subdomain"), "plain");
});
