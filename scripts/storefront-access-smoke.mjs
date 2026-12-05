#!/usr/bin/env node
/**
 * Storefront access smoke test (plan §5 route matrix).
 *
 * Read-only except for POST /api/storefront/unlock and /lock, which are the
 * flows under test.
 *
 * Usage:
 *   BASE_URL=http://localhost:3000 SUBDOMAIN=nyla STORE_ID=<uuid> node scripts/storefront-access-smoke.mjs
 *
 * Environment:
 *   BASE_URL          App origin. Default http://localhost:3000
 *   SUBDOMAIN         Store subdomain under test (required)
 *   STORE_ID          Store uuid for the headless API rows (headless rows SKIP without it)
 *   PASSWORD          Storefront password. When set in password mode, unlock/cookie rows run
 *   STORE_HOST        Optional explicit Host header, e.g. nyla.pixeocommerce.com
 *   SECOND_SUBDOMAIN  Optional second password-protected store for the cookie-isolation row
 *   EXPECT_MODE       public | password | offline | suspended. Default public
 *   PRODUCT_PATH      Deep link used for the 503 row. Default /product/__smoke_missing__
 *   CHECK_RATE_LIMIT  Set to 1 to spend 6 wrong unlocks and assert the 429
 *   TIMEOUT_MS        Per-request timeout. Default 15000
 *
 * Why node:http instead of fetch: the storefront is selected by hostname, but
 * Windows does not resolve *.localhost, and undici (global fetch) overwrites a
 * caller-supplied Host header. node:http sends the Host header we need while
 * still connecting to BASE_URL, so the same script works locally and against
 * production. Redirects are never followed: the 303/503 statuses are the test.
 */

import http from "node:http";
import https from "node:https";

const ACCESS_COOKIE = "__pxc_store";
const COOKIE_ATTRS = ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"];

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const SUBDOMAIN = (process.env.SUBDOMAIN || "").trim();
const STORE_ID = (process.env.STORE_ID || "").trim();
const PASSWORD = process.env.PASSWORD || "";
const SECOND_SUBDOMAIN = (process.env.SECOND_SUBDOMAIN || "").trim();
const EXPECT_MODE = (process.env.EXPECT_MODE || "public").trim().toLowerCase();
const PRODUCT_PATH = process.env.PRODUCT_PATH || "/product/__smoke_missing__";
const CHECK_RATE_LIMIT = process.env.CHECK_RATE_LIMIT === "1";
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 15000);

const VALID_MODES = ["public", "password", "offline", "suspended"];

const base = new URL(BASE_URL);
if (!["http:", "https:"].includes(base.protocol)) {
  console.error(`BASE_URL must be http(s), got ${BASE_URL}`);
  process.exit(2);
}
if (!SUBDOMAIN) {
  console.error("SUBDOMAIN is required, e.g. SUBDOMAIN=nyla");
  process.exit(2);
}
if (!VALID_MODES.includes(EXPECT_MODE)) {
  console.error(`EXPECT_MODE must be one of ${VALID_MODES.join(", ")}`);
  process.exit(2);
}

const isLoopback =
  base.hostname === "localhost" ||
  base.hostname === "127.0.0.1" ||
  base.hostname === "::1";

function hostFor(subdomain) {
  if (process.env.STORE_HOST) return process.env.STORE_HOST;
  const root = base.hostname.replace(/^www\./, "");
  const port = base.port ? `:${base.port}` : "";
  return isLoopback ? `${subdomain}.localhost${port}` : `${subdomain}.${root}${port}`;
}

const storeHost = hostFor(SUBDOMAIN);
const storeOrigin = `${base.protocol}//${storeHost}`;

const results = [];

function record(name, ok, detail, skipped = false) {
  const status = skipped ? "SKIP" : ok ? "PASS" : "FAIL";
  results.push({ name, status, detail });
  console.log(`${status.padEnd(4)} ${name}${detail ? `  [${detail}]` : ""}`);
}

function request(path, { method = "GET", host = base.host, cookie, headers = {}, body, json } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const payload = json === undefined ? body : JSON.stringify(json);
    const hdrs = {
      host,
      accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "user-agent": "pxc-storefront-access-smoke/1.0",
      ...headers,
    };
    if (cookie) hdrs.cookie = cookie;
    if (payload !== undefined) {
      hdrs["content-length"] = Buffer.byteLength(payload);
      if (!hdrs["content-type"]) {
        hdrs["content-type"] = json === undefined ? "text/plain" : "application/json";
      }
    }

    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method,
        headers: hdrs,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error(`timeout after ${TIMEOUT_MS}ms`)));
    req.on("error", reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

function header(res, name) {
  const v = res.headers[name.toLowerCase()];
  return Array.isArray(v) ? v.join(", ") : v || "";
}

function headerHas(res, name, needle) {
  return header(res, name).toLowerCase().includes(needle.toLowerCase());
}

function jsonBody(res) {
  try {
    return JSON.parse(res.body);
  } catch {
    return null;
  }
}

function errorCode(res) {
  return jsonBody(res)?.error?.code || "";
}

function looksLocked(res) {
  return res.body.includes("/api/storefront/unlock") || res.body.includes("Private drop");
}

function setCookie(res) {
  const raw = res.headers["set-cookie"] || [];
  const found = raw.find((c) => c.startsWith(`${ACCESS_COOKIE}=`));
  if (!found) return null;
  return {
    pair: found.split(";")[0],
    header: found,
    attrs: found.split(";").slice(1).map((s) => s.trim()),
    value: found.slice(ACCESS_COOKIE.length + 1).split(";")[0],
  };
}

function cookieFlagsText(c) {
  return COOKIE_ATTRS.map((a) => `${a.split("=")[0]}:${c.attrs.some((x) => x.toLowerCase() === a.toLowerCase()) ? "yes" : "NO"}`).join(",");
}

function headersDetail(res, names = ["cache-control", "vary", "x-robots-tag", "retry-after"]) {
  return names
    .filter((n) => header(res, n))
    .map((n) => `${n}=${header(res, n)}`)
    .join(" ");
}

async function main() {
  console.log(`Storefront access smoke test`);
  console.log(`  base=${BASE_URL}  host=${storeHost}  mode=${EXPECT_MODE}`);
  console.log(`  store=${SUBDOMAIN}${STORE_ID ? ` (${STORE_ID})` : " (no STORE_ID: headless rows skip)"}`);
  console.log(`  password=${PASSWORD ? "set" : "not set"}${SECOND_SUBDOMAIN ? `  second=${SECOND_SUBDOMAIN}` : ""}`);
  console.log("");

  const locked = EXPECT_MODE !== "public";
  const isPassword = EXPECT_MODE === "password";

  // ---- Row 1: storefront homepage -------------------------------------
  {
    let res;
    try {
      res = await request("/", { host: storeHost });
    } catch (err) {
      record("GET / (store host)", false, `request failed: ${err.message}`);
    }
    if (res) {
      if (isPassword) {
        const ok =
          res.status === 200 &&
          looksLocked(res) &&
          headerHas(res, "cache-control", "no-store") &&
          headerHas(res, "vary", "cookie") &&
          headerHas(res, "x-robots-tag", "noindex");
        record("GET / -> 200 password page, noindex, no-store, Vary: Cookie", ok, `status=${res.status} ${headersDetail(res)}`);
      } else if (EXPECT_MODE === "public") {
        const ok = res.status === 200 && !looksLocked(res);
        record("GET / -> 200 public store", ok, `status=${res.status}${looksLocked(res) ? " locked-page-unexpected" : ""}`);
      } else {
        const ok = res.status === 200 && headerHas(res, "x-robots-tag", "noindex");
        record(`GET / -> 200 existing ${EXPECT_MODE} gate, noindex`, ok, `status=${res.status} ${headersDetail(res)}`);
      }
    }
  }

  // ---- Row 2: deep link ------------------------------------------------
  {
    let res;
    try {
      res = await request(PRODUCT_PATH, { host: storeHost });
    } catch (err) {
      record(`GET ${PRODUCT_PATH}`, false, `request failed: ${err.message}`);
    }
    if (res) {
      if (isPassword) {
        const ok =
          res.status === 503 &&
          Number(header(res, "retry-after")) > 0 &&
          headerHas(res, "x-robots-tag", "noindex");
        record(`GET ${PRODUCT_PATH} -> 503 + Retry-After + noindex`, ok, `status=${res.status} ${headersDetail(res)}`);
      } else if (EXPECT_MODE === "public") {
        const ok = res.status !== 503 && res.status < 500;
        record(`GET ${PRODUCT_PATH} -> not gated (200/404)`, ok, `status=${res.status}`);
      } else {
        const ok = res.status === 200 && headerHas(res, "x-robots-tag", "noindex");
        record(`GET ${PRODUCT_PATH} -> existing ${EXPECT_MODE} gate`, ok, `status=${res.status} ${headersDetail(res)}`);
      }
    }
  }

  // ---- Rows 3-5: headless reads ---------------------------------------
  const headlessRows = [
    ["products", "products"],
    ["categories", "categories"],
    ["pages", "pages"],
  ];
  if (!STORE_ID) {
    for (const [label] of headlessRows) {
      record(`Headless ${label}`, false, "STORE_ID not set", true);
    }
  } else {
    for (const [label, segment] of headlessRows) {
      let res;
      try {
        res = await request(`/api/headless/stores/${STORE_ID}/${segment}`, {
          host: base.host,
          headers: { accept: "application/json" },
        });
      } catch (err) {
        record(`Headless ${label}`, false, `request failed: ${err.message}`);
        continue;
      }
      const code = errorCode(res);
      if (EXPECT_MODE === "public") {
        record(`Headless ${label} -> 200`, res.status === 200, `status=${res.status}${code ? ` code=${code}` : ""}`);
      } else if (isPassword) {
        record(
          `Headless ${label} -> 403 STOREFRONT_LOCKED`,
          res.status === 403 && code === "STOREFRONT_LOCKED",
          `status=${res.status} code=${code || "none"}`
        );
      } else {
        record(
          `Headless ${label} -> 403 STORE_DISABLED`,
          res.status === 403 && code === "STORE_DISABLED",
          `status=${res.status} code=${code || "none"}`
        );
      }
    }
  }

  // ---- Row 6: headless checkout ---------------------------------------
  if (!STORE_ID) {
    record("Headless checkout", false, "STORE_ID not set", true);
  } else {
    const sendCheckout = (cookie) =>
      request(`/api/headless/stores/${STORE_ID}/checkout`, {
        method: "POST",
        host: base.host,
        cookie,
        headers: { accept: "application/json" },
        json: { items: [] },
      });
    let res;
    try {
      res = await sendCheckout(undefined);
    } catch (err) {
      record("Headless checkout", false, `request failed: ${err.message}`);
    }
    if (res) {
      const code = errorCode(res);
      if (EXPECT_MODE === "public") {
        // Empty items fail zod validation (400); that still proves the gate is open.
        const ok = (res.status === 200 || res.status === 400) && code !== "STOREFRONT_LOCKED" && code !== "STORE_DISABLED";
        record("Headless checkout -> gate open (200/400 validation)", ok, `status=${res.status}${code ? ` code=${code}` : ""}`);
      } else if (isPassword) {
        record(
          "Headless checkout -> 403 STOREFRONT_LOCKED",
          res.status === 403 && code === "STOREFRONT_LOCKED",
          `status=${res.status} code=${code || "none"}`
        );
      } else {
        record(
          "Headless checkout -> 403 STORE_DISABLED",
          res.status === 403 && code === "STORE_DISABLED",
          `status=${res.status} code=${code || "none"}`
        );
      }
    }
  }

  // ---- Row 7: unlock rejects ------------------------------------------
  const unlock = (payload, opts = {}) =>
    request("/api/storefront/unlock", {
      method: "POST",
      host: storeHost,
      headers: { accept: "application/json", origin: storeOrigin, ...opts.headers },
      json: payload,
      ...opts,
    });

  if (EXPECT_MODE === "public") {
    record("Unlock wrong password -> 401", false, "n/a for a public store", true);
    record("Unlock cross-site Origin -> 403", false, "n/a for a public store", true);
  } else {
    let res;
    try {
      res = await unlock({ subdomain: SUBDOMAIN, password: "wrong-smoke-password", returnTo: "/" });
    } catch (err) {
      record("Unlock wrong password -> 401", false, `request failed: ${err.message}`);
    }
    if (res) {
      const echoed = res.body.includes("wrong-smoke-password");
      record("Unlock wrong password -> 401, password not echoed", res.status === 401 && !echoed, `status=${res.status}${echoed ? " PASSWORD-ECHOED" : ""}`);
    }

    try {
      res = await unlock(
        { subdomain: SUBDOMAIN, password: "wrong-smoke-password", returnTo: "/" },
        { headers: { origin: "https://evil.example" } }
      );
    } catch (err) {
      record("Unlock cross-site Origin -> 403", false, `request failed: ${err.message}`);
    }
    if (res) {
      record("Unlock cross-site Origin -> 403", res.status === 403, `status=${res.status}`);
    }
  }

  // ---- Rows 8-12: correct unlock + cookie -----------------------------
  let cookie = null;
  if (isPassword && PASSWORD) {
    let res;
    try {
      // Browser form post: the route answers 303 + Set-Cookie (JSON callers get 200 instead).
      res = await request("/api/storefront/unlock", {
        method: "POST",
        host: storeHost,
        headers: {
          accept: "text/html",
          origin: storeOrigin,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ subdomain: SUBDOMAIN, password: PASSWORD, returnTo: "/" }).toString(),
      });
    } catch (err) {
      record("Unlock correct password -> 303 + Set-Cookie", false, `request failed: ${err.message}`);
    }
    if (res) {
      const sc = setCookie(res);
      const flagsOk =
        !!sc &&
        COOKIE_ATTRS.every((a) => sc.attrs.some((x) => x.toLowerCase() === a.toLowerCase())) &&
        !sc.attrs.some((x) => x.toLowerCase().startsWith("domain="));
      // The route may send an absolute Location; accept it when it resolves to "/" on the
      // store host or on BASE_URL's host (local next start can answer on localhost:<port>).
      const rawLocation = header(res, "location");
      let locationOk = !rawLocation;
      if (rawLocation) {
        try {
          const loc = new URL(rawLocation, storeOrigin);
          const allowedHosts = new Set([storeHost, base.host]);
          locationOk = loc.pathname === "/" && allowedHosts.has(loc.host);
        } catch {
          locationOk = false;
        }
      }
      record(
        "Unlock correct password -> 303 + HttpOnly/Secure/SameSite=Lax/Path=/",
        res.status === 303 && flagsOk && locationOk,
        `status=${res.status}${sc ? ` cookie=${cookieFlagsText(sc)}` : " no-cookie"} location=${header(res, "location") || "-"}`
      );
      if (sc) cookie = sc.pair;
    }

    if (cookie) {
      // Homepage now shows the store, not the password page.
      try {
        res = await request("/", { host: storeHost, cookie });
        record("GET / with cookie -> unlocked store", res.status === 200 && !looksLocked(res), `status=${res.status}`);
      } catch (err) {
        record("GET / with cookie -> unlocked store", false, `request failed: ${err.message}`);
      }

      // Deep link is served instead of 503.
      try {
        res = await request(PRODUCT_PATH, { host: storeHost, cookie });
        record(`GET ${PRODUCT_PATH} with cookie -> not 503`, res.status !== 503, `status=${res.status}`);
      } catch (err) {
        record(`GET ${PRODUCT_PATH} with cookie -> not 503`, false, `request failed: ${err.message}`);
      }

      // Headless reads accept the cookie.
      if (STORE_ID) {
        try {
          res = await request(`/api/headless/stores/${STORE_ID}/products`, {
            host: base.host,
            cookie,
            headers: { accept: "application/json" },
          });
          record("Headless products with cookie -> 200", res.status === 200, `status=${res.status}`);
        } catch (err) {
          record("Headless products with cookie -> 200", false, `request failed: ${err.message}`);
        }

        // Checkout stays closed in password mode even with a cookie.
        try {
          res = await request(`/api/headless/stores/${STORE_ID}/checkout`, {
            method: "POST",
            host: base.host,
            cookie,
            headers: { accept: "application/json" },
            json: { items: [] },
          });
          record(
            "Headless checkout with cookie -> 403 STOREFRONT_LOCKED",
            res.status === 403 && errorCode(res) === "STOREFRONT_LOCKED",
            `status=${res.status} code=${errorCode(res) || "none"}`
          );
        } catch (err) {
          record("Headless checkout with cookie -> 403 STOREFRONT_LOCKED", false, `request failed: ${err.message}`);
        }
      }

      // Lock clears the cookie.
      try {
        res = await request("/api/storefront/lock", {
          method: "POST",
          host: storeHost,
          cookie,
          headers: { origin: storeOrigin },
        });
        const sc = setCookie(res);
        const cleared = !!sc && (sc.attrs.some((a) => /max-age=0/i.test(a)) || sc.value === "");
        record("POST /api/storefront/lock -> 303 and clears cookie", res.status === 303 && cleared, `status=${res.status} cleared=${cleared}`);
      } catch (err) {
        record("POST /api/storefront/lock -> 303 and clears cookie", false, `request failed: ${err.message}`);
      }
    } else {
      for (const name of [
        "GET / with cookie -> unlocked store",
        `GET ${PRODUCT_PATH} with cookie -> not 503`,
        "Headless products with cookie -> 200",
        "Headless checkout with cookie -> 403 STOREFRONT_LOCKED",
        "POST /api/storefront/lock -> 303 and clears cookie",
      ]) {
        record(name, false, "no cookie from unlock", true);
      }
    }
  } else {
    for (const name of [
      "Unlock correct password -> 303 + Set-Cookie",
      "GET / with cookie -> unlocked store",
      `GET ${PRODUCT_PATH} with cookie -> not 503`,
      "Headless products with cookie -> 200",
      "Headless checkout with cookie -> 403 STOREFRONT_LOCKED",
      "POST /api/storefront/lock -> 303 and clears cookie",
    ]) {
      record(name, false, isPassword ? "PASSWORD not set" : "n/a outside password mode", true);
    }
  }

  // ---- Cookie isolation (optional) ------------------------------------
  if (SECOND_SUBDOMAIN && cookie) {
    try {
      const res = await request("/", { host: hostFor(SECOND_SUBDOMAIN), cookie });
      const isolated = res.status === 200 && looksLocked(res);
      record("Cookie from store A rejected on store B (B locked)", isolated, `status=${res.status}${isolated ? "" : " store-B-not-locked-or-other-mode"}`);
    } catch (err) {
      record("Cookie from store A rejected on store B (B locked)", false, `request failed: ${err.message}`);
    }
  } else {
    record("Cookie from store A rejected on store B (B locked)", false, "SECOND_SUBDOMAIN or cookie not available", true);
  }

  // ---- Row 13: never-gated paths --------------------------------------
  {
    let res;
    try {
      res = await request("/_next/static/__smoke_missing__.js", { host: storeHost });
      record("GET /_next/static/* not gated (404/200)", res.status !== 503 && res.status !== 429, `status=${res.status}`);
    } catch (err) {
      record("GET /_next/static/* not gated (404/200)", false, `request failed: ${err.message}`);
    }
    try {
      res = await request("/api/webhooks/__smoke_missing__", {
        method: "POST",
        host: storeHost,
        json: { ping: true },
      });
      record("POST /api/webhooks/* not gated (not 503)", res.status !== 503, `status=${res.status}`);
    } catch (err) {
      record("POST /api/webhooks/* not gated (not 503)", false, `request failed: ${err.message}`);
    }
  }

  // ---- Optional: rate limit (opt-in; costs a one-minute lockout) ------
  if (CHECK_RATE_LIMIT && isPassword) {
    let saw429 = false;
    let detail = "";
    for (let i = 0; i < 6; i += 1) {
      try {
        const res = await unlock({ subdomain: SUBDOMAIN, password: `rate-limit-${i}`, returnTo: "/" });
        detail += `${i + 1}:${res.status} `;
        if (res.status === 429) {
          saw429 = header(res, "retry-after") !== "";
          break;
        }
      } catch (err) {
        detail += `${i + 1}:err `;
      }
    }
    record("6th wrong unlock within a minute -> 429 + Retry-After", saw429, detail.trim());
  } else {
    record("6th wrong unlock within a minute -> 429 + Retry-After", false, "CHECK_RATE_LIMIT not enabled", true);
  }

  const failed = results.filter((r) => r.status === "FAIL");
  const skipped = results.filter((r) => r.status === "SKIP");
  console.log("");
  console.log(`Summary: ${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped`);
  if (failed.length) {
    console.log("Failed rows:");
    for (const r of failed) console.log(`  - ${r.name} [${r.detail}]`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Smoke test crashed: ${err.stack || err.message}`);
  process.exit(2);
});
