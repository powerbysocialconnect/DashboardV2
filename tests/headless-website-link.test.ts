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
const {
  checkHeadlessReachability,
  handlePutHeadlessLink,
  pickVercelProductionDomain,
} = await import("../lib/admin/headlessLink");
const { runProxy } = await import("../proxy");

function makeDeps(overrides: Partial<Parameters<typeof handlePutHeadlessLink>[1]> = {}) {
  const updates: Array<{
    storeId: string;
    fields: { custom_storefront_url: string | null; hosted_vercel_project_id: string | null };
  }> = [];
  const audits: Array<{
    store_id: string;
    action: string;
    details: Record<string, unknown>;
    performed_by: string;
  }> = [];

  const deps: Parameters<typeof handlePutHeadlessLink>[1] = {
    requireAdmin: async () => ({ userId: "admin-1" }),
    getStore: async (id) => ({ id }),
    findStoreByUrl: async () => null,
    findStoreByProjectId: async () => null,
    updateStore: async (storeId, fields) => {
      updates.push({ storeId, fields });
    },
    logAction: async (input) => {
      audits.push(input);
    },
    checkReachability: async () => ({ reachable: true, status: 200 }),
    dashboardHost: "dashboard.pixeocommerce.com",
    ...overrides,
  };

  return { deps, updates, audits };
}

test("1. Save with http://shop.x.com/path stores https://shop.x.com", async () => {
  const { deps, updates } = makeDeps();
  const res = await handlePutHeadlessLink(
    { storeId: "store-1", url: "http://shop.x.com/path?a=1", projectId: "prj_1" },
    deps
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.custom_storefront_url, "https://shop.x.com");
  assert.equal(updates[0].fields.custom_storefront_url, "https://shop.x.com");
});

test("2. https://abc.pixeocommerce.com returns 400 platform_domain", async () => {
  const { deps, updates } = makeDeps();
  const res = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://abc.pixeocommerce.com" },
    deps
  );
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "platform_domain");
  assert.equal(updates.length, 0);
});

test("3. URL already used by another store returns 400 in_use", async () => {
  const { deps, updates } = makeDeps({
    findStoreByUrl: async () => ({ id: "store-other" }),
  });
  const res = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.driptonia.com" },
    deps
  );
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "in_use");
  assert.equal(updates.length, 0);
});

test("4. Unreachable URL or bad SSL returns 400 not_reachable and saves nothing", async () => {
  const badSslCheck = () =>
    checkHeadlessReachability("https://shop.driptonia.com", async () => {
      const err = new Error("certificate has expired") as Error & { code: string };
      err.code = "CERT_HAS_EXPIRED";
      throw err;
    });

  const { deps, updates } = makeDeps({
    checkReachability: badSslCheck,
  });
  const res = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.driptonia.com" },
    deps
  );
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "not_reachable");
  assert.equal(res.body.error, "SSL not ready yet");
  assert.equal(updates.length, 0);
});

test("5. Non-admin returns 403", async () => {
  const { deps, updates } = makeDeps({
    requireAdmin: async () => {
      const err = new Error("Forbidden") as Error & { status: number; code: string };
      err.status = 403;
      err.code = "FORBIDDEN";
      throw err;
    },
  });
  const res = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.driptonia.com" },
    deps
  );
  assert.equal(res.status, 403);
  assert.equal(updates.length, 0);
});

test("6. Save writes both columns + audit row; Unlink clears both + audit row", async () => {
  const { deps, updates, audits } = makeDeps();
  const saveRes = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.driptonia.com", projectId: "prj_driptonia" },
    deps
  );
  assert.equal(saveRes.status, 200);
  assert.deepEqual(updates[0].fields, {
    custom_storefront_url: "https://shop.driptonia.com",
    hosted_vercel_project_id: "prj_driptonia",
  });
  assert.equal(audits[0].action, "headless_linked");
  assert.deepEqual(audits[0].details, {
    url: "https://shop.driptonia.com",
    projectId: "prj_driptonia",
  });

  const unlinkRes = await handlePutHeadlessLink(
    { storeId: "store-1", unlink: true },
    deps
  );
  assert.equal(unlinkRes.status, 200);
  assert.deepEqual(updates[1].fields, {
    custom_storefront_url: null,
    hosted_vercel_project_id: null,
    hosted_site_paused_at: null,
  });
  assert.equal(audits[1].action, "headless_unlinked");
});

test("9. Hardening: rejects IP/localhost/.local/.internal/non-443, checks projectId uniqueness, and swallows audit errors", async () => {
  for (const bad of [
    "https://127.0.0.1",
    "https://169.254.169.254",
    "https://localhost",
    "https://store.local",
    "https://api.internal",
    "https://shop.x.com:8443",
  ]) {
    const { deps } = makeDeps();
    const res = await handlePutHeadlessLink({ storeId: "store-1", url: bad }, deps);
    assert.equal(res.status, 400, `expected 400 for ${bad}`);
    assert.equal(res.body.code, "invalid_url");
  }

  const { deps: projConflictDeps, updates: projUpdates } = makeDeps({
    findStoreByProjectId: async () => ({ id: "store-other" }),
  });
  const conflictRes = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.x.com", projectId: "prj_taken" },
    projConflictDeps
  );
  assert.equal(conflictRes.status, 400);
  assert.equal(conflictRes.body.code, "in_use");
  assert.equal(projUpdates.length, 0);

  const { deps: auditErrDeps } = makeDeps({
    logAction: async () => {
      throw new Error("audit insert failed");
    },
  });
  const okRes = await handlePutHeadlessLink(
    { storeId: "store-1", url: "https://shop.x.com", projectId: "prj_1" },
    auditErrDeps
  );
  assert.equal(okRes.status, 200);
});

test("7. With hosted_site_paused_at set, the proxy does not redirect", async () => {
  const req = new NextRequest("https://driptonia.pixeocommerce.com/", {
    headers: { host: "driptonia.pixeocommerce.com" },
  });
  const res = await runProxy(req, {
    resolveGate: async () => ({
      store_id: "store-driptonia",
      subdomain: "driptonia",
      effective_state: "active",
      public_notice_copy: null,
      name: "Driptonia",
      logo_url: null,
      primary_domain: null,
      storefront_password_version: 1,
      custom_storefront_url: "https://shop.driptonia.com",
      hosted_site_paused_at: "2026-12-06T10:00:00.000Z",
    }),
    verifyToken: async () => false,
    updateSessionFn: async () => NextResponse.next(),
    findOfflineStoreFn: async () => null,
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("location"), null);
  assert.equal(res.headers.get("x-store-subdomain"), "driptonia");
});

test("8. Vercel project domain pre-fill picks verified production domain, not *.vercel.app or redirects", () => {
  const picked = pickVercelProductionDomain([
    { name: "driptonia.vercel.app", verified: true, redirect: null },
    { name: "www.driptonia.com", verified: true, redirect: "shop.driptonia.com" },
    { name: "unverified.driptonia.com", verified: false, redirect: null },
    { name: "shop.driptonia.com", verified: true, redirect: null },
  ]);
  assert.equal(picked, "https://shop.driptonia.com");
});
