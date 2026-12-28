
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { hash } from "@node-rs/argon2";

// Build first with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54385,
// NEXT_PUBLIC_SUPABASE_ANON_KEY=local-fixture-anon and placeholder Stripe keys.
const databasePort = 54385;
const appPort = 54386;
const databaseUrl = `http://127.0.0.1:${databasePort}`;
const host = `private-shop.localhost:${appPort}`;
const storeId = "00000000-0000-4000-8000-000000000002";
const ownerId = "00000000-0000-4000-8000-000000000003";
const productId = "00000000-0000-4000-8000-000000000004";
const productName = "Private Fixture Jacket";
const productDescription = "Unreleased jacket description";
const password = "Fixture-Password-42";
const detailPath = `/product/${productId}`;

function send(path, { headers, method = "GET", body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({
      host: "localhost", port: appPort, path, method,
      headers: { host, ...headers },
    }, async (res) => {
      try {
        let text = "";
        res.setEncoding("utf8");
        for await (const chunk of res) text += chunk;
        resolve({ status: res.statusCode, headers: res.headers, text });
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
    req.end(body);
  });
}

test("production app enforces storefront access through HTML, metadata, SEO and headless routes", { timeout: 60000 }, async (t) => {
  let version = 3;
  let state = "password_locked";
  let catalogueReads = 0;
  let readError = false;
  const passwordHash = await hash(password);
  const product = {
    id: productId, store_id: storeId, name: productName, description: productDescription,
    price: 25, stock: 9, active: true, image_urls: [], product_categories: [],
    product_variants: [], product_option_groups: [],
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url, databaseUrl);
    const key = req.headers.apikey;
    const service = key === "local-fixture-service";
    const canRead = service || state === "active";
    const store = {
      id: storeId, owner_id: ownerId, name: "Fixture Store", subdomain: "private-shop",
      description: "Fixture store catalog", access_mode: state === "active" ? "public" : "password", storefront_password_version: version,
      storefront_page: { headline: "Fixture holding page" }, public_status: "active",
      billing_status: state === "suspended_unpaid" ? "suspended" : "active", is_disabled: state === "disabled", currency: "GBP", branding: {},
      stripe_connected: false, status: "active", custom_storefront_url: "https://shop.example.test",
    };
    const json = (data, status = 200) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    const rows = (data) => json(req.headers.accept === "application/vnd.pgrst.object+json" ? data[0] : data);
    switch (url.pathname) {
      case "/rest/v1/rpc/resolve_store_gate":
        return json([{ store_id: storeId, subdomain: store.subdomain, effective_state: state, storefront_password_version: version }]);
      case "/rest/v1/stores":
        if (!service && url.searchParams.get("select")?.includes("access_mode")) {
          return json({ code: "42501", message: "permission denied for table stores" }, 403);
        }
        if (readError && service) return json({ message: "fixture read failed" }, 500);
        if (service && url.searchParams.get("id") !== "eq." + storeId && url.searchParams.get("subdomain") !== "eq.private-shop") {
          return rows([]);
        }
        return rows(canRead ? [store] : []);
      case "/rest/v1/products":
        catalogueReads++;
        res.setHeader("Content-Range", canRead ? "0-0/1" : "*/0");
        return rows(canRead ? [product] : []);
      case "/rest/v1/categories":
        return rows(canRead ? [{ id: "category", name: "Private Fixture Collection", slug: "fixture" }] : []);
      case "/rest/v1/store_pages":
        return rows(canRead ? [{ title: "Private Fixture Page", slug: "fixture-page", is_published: true, content_json: [] }] : []);
      case "/rest/v1/store_access_secrets":
        return rows(service ? [{ password_hash: passwordHash }] : []);
      case "/rest/v1/storefront_unlock_attempts":
        if (req.method === "HEAD") return res.writeHead(200, { "Content-Range": "*/0" }).end();
        return res.writeHead(201).end();
      case "/auth/v1/user":
        return json({ id: ownerId, app_metadata: {}, user_metadata: {}, aud: "authenticated" });
      default:
        return rows([]);
    }
  });
  server.listen(databasePort, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "localhost", "-p", String(appPort)], {
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: databaseUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-fixture-anon",
      SUPABASE_SERVICE_ROLE_KEY: "local-fixture-service",
      STOREFRONT_ACCESS_SECRET: "local-fixture-access-secret",
      STRIPE_SECRET_KEY: "sk_test_local_fixture",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  app.stdout.on("data", (chunk) => { output += chunk; });
  app.stderr.on("data", (chunk) => { output += chunk; });
  t.after(() => { app.kill(); });
  for (let i = 0; i < 100 && !output.includes("Ready in") && app.exitCode === null; i++) await delay(100);
  assert.match(output, /Ready in/);

  const root = await send("/");
  assert.equal(root.status, 200, JSON.stringify(root.headers) + output);
  assert.match(root.text, /Fixture holding page/);
  assert.doesNotMatch(root.text, /Private Fixture Jacket|Unreleased jacket description|Private Fixture Page/);
  for (const path of [detailPath, "/collections/fixture", "/fixture-page", "/checkout", "/any/missing/link"]) {
    const locked = await send(path);
    assert.equal(locked.status, 503, output);
    assert.equal(locked.headers["retry-after"], "3600");
    assert.equal(locked.headers["x-robots-tag"], "noindex, nofollow");
    assert.match(locked.headers["cache-control"], /no-store/);
    assert.match(locked.headers.vary, /cookie/i);
    assert.match(locked.text, /Fixture holding page/);
    assert.doesNotMatch(locked.text, /Private Fixture Jacket|Unreleased jacket description|Private Fixture Collection|Private Fixture Page/);
  }
  assert.equal(catalogueReads, 0);
  assert.doesNotMatch((await send("/sitemap.xml")).text, /<loc>/);
  assert.match((await send("/robots.txt")).text, /Disallow: \//);

  const api = `/api/headless/stores/${storeId}`;
  for (const resource of ["/products", "/categories", "/pages"]) {
    const lockedRead = await send(api + resource);
    assert.equal(lockedRead.status, 403);
    assert.equal(JSON.parse(lockedRead.text).error.code, "STOREFRONT_LOCKED");
  }
  const wrongPassword = new URLSearchParams({ subdomain: "private-shop", password: "incorrect", returnTo: detailPath }).toString();
  const rejected = await send("/api/storefront/unlock", {
    method: "POST",
    headers: { origin: "http://" + host, "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(wrongPassword) },
    body: wrongPassword,
  });
  assert.equal(rejected.status, 303);
  const retry = new URL(rejected.headers.location, "http://" + host);
  assert.equal(retry.searchParams.get("error"), "incorrect");
  assert.match((await send(retry.pathname + retry.search)).text, /Incorrect password/);

  const form = new URLSearchParams({ subdomain: "private-shop", password, returnTo: detailPath }).toString();
  const unlock = await send("/api/storefront/unlock", {
    method: "POST",
    headers: { origin: "http://" + host, "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(form) },
    body: form,
  });
  assert.equal(unlock.status, 303, unlock.text + output);
  assert.equal(new URL(unlock.headers.location, "http://" + host).href, "http://" + host + detailPath);
  const cookie = unlock.headers["set-cookie"][0].split(";")[0];
  const lock = await send("/api/storefront/lock", { method: "POST", headers: { cookie, origin: "http://" + host } });
  assert.equal(lock.status, 303);
  assert.equal(lock.headers.location, "/");
  assert.match(lock.headers["set-cookie"][0], /Max-Age=0/);
  const headers = { cookie };
  const unlocked = await send(detailPath, { headers });
  assert.equal(unlocked.status, 200, output);
  assert.match(unlocked.text, /Private Fixture Jacket/);
  assert.match((await send("/", { headers })).text, /Private Fixture Jacket/);
  const apiRead = await send(api + "/products", { headers: { "X-PXC-Storefront-Token": cookie.split("=")[1] } });
  assert.equal(apiRead.status, 200, apiRead.text);
  assert.equal(JSON.parse(apiRead.text).products[0].name, productName);
  assert.match((await send(api + "/categories", { headers })).text, /Private Fixture Collection/);
  assert.match((await send(api + "/pages", { headers })).text, /Private Fixture Page/);
  const prefixed = await send("/store/private-shop" + detailPath, { headers });
  assert.equal(prefixed.status, 308);
  assert.equal(new URL(prefixed.headers.location, "http://" + host).pathname, detailPath);
  assert.match(prefixed.headers["cache-control"], /no-store/);
  assert.match(apiRead.headers["cache-control"], /no-store/);
  const checkout = await send(api + "/checkout", { method: "POST", headers });
  assert.equal(checkout.status, 403);
  assert.equal(JSON.parse(checkout.text).error.code, "STOREFRONT_LOCKED");
  assert.match((await send("/cart", { headers })).text, /Checkout is unavailable/);
  assert.match((await send("/checkout", { headers })).text, /Checkout is unavailable/);

  version++;
  assert.equal((await send(detailPath, { headers })).status, 503);
  assert.equal((await send(api + "/products", { headers })).status, 403);
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const ownerSession = Buffer.from(JSON.stringify({
    access_token: "eyJhbGciOiJIUzI1NiJ9." + payload + ".Zml4dHVyZQ",
    refresh_token: "fixture-refresh-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  })).toString("base64url");
  const owner = await send(detailPath, { headers: { cookie: "sb-127-auth-token=base64-" + ownerSession } });
  assert.equal(owner.status, 200, output);
  assert.match(owner.text.replaceAll("<!-- -->", ""), /Preview: store is password protected/);
  assert.match(owner.text, /Private Fixture Jacket/);

  state = "active";
  assert.match((await send(detailPath)).text, /Private Fixture Jacket/);
  assert.equal((await send(api + "/products")).status, 200);
  assert.equal((await send(api + "/checkout", { method: "POST" })).status, 400);

  state = "password_locked";
  version++;
  assert.equal((await send(detailPath, { headers })).status, 503);
  for (const unavailable of ["disabled", "suspended_unpaid"]) {
    state = unavailable;
    assert.equal((await send("/")).status, 503);
    const denied = await send(api + "/products", { headers });
    assert.equal(denied.status, 403);
    assert.equal(JSON.parse(denied.text).error.code, "STORE_DISABLED");
    assert.equal((await send(api + "/checkout", { method: "POST", headers })).status, 403);
  }

  state = "password_locked";
  readError = true;
  const failedRead = await send("/");
  // Failed store reads intentionally throw (500) so the error page can retry rather than returning a false 404.
  assert.equal(failedRead.status, 500, output);
  assert.doesNotMatch(failedRead.text, /Private Fixture Jacket/);
});
