import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  matchesAdminStallSearch,
  resolveStallDomain,
  stallPublicUrl,
} from "@/lib/admin/stallsList";
import { isFounderForStallOverride } from "@/lib/stalls/setupService";

test("resolveStallDomain prefers working primary domain, ignores removed, and handles pending", () => {
  const empty = resolveStallDomain([]);
  assert.deepEqual(empty, {
    customDomain: null,
    verificationStatus: null,
    sslStatus: null,
    working: false,
    allDomains: [],
  });

  const removedOnly = resolveStallDomain([
    { domain: "old.example.com", is_primary: true, verification_status: "removed", ssl_status: "active" },
  ]);
  assert.equal(removedOnly.customDomain, null);
  assert.equal(removedOnly.working, false);

  const mixed = resolveStallDomain([
    { domain: "pending.example.com", is_primary: true, verification_status: "pending", ssl_status: "pending" },
    { domain: "lafamousboutique.com", is_primary: false, verification_status: "verified", ssl_status: "active" },
    { domain: "removed.example.com", is_primary: false, verification_status: "removed", ssl_status: "active" },
  ]);
  assert.equal(mixed.customDomain, "lafamousboutique.com");
  assert.equal(mixed.working, true);
  assert.deepEqual(mixed.allDomains, ["pending.example.com", "lafamousboutique.com"]);

  const pendingOnly = resolveStallDomain([
    { domain: "https://Pending.Example.com/", is_primary: true, verification_status: "pending", ssl_status: "pending" },
  ]);
  assert.equal(pendingOnly.customDomain, "pending.example.com");
  assert.equal(pendingOnly.working, false);
});

test("stallPublicUrl uses working custom domain first, otherwise subdomain", () => {
  assert.equal(
    stallPublicUrl({
      subdomain: "lafamousboutique",
      customDomain: "lafamousboutique.com",
      customDomainWorking: true,
    }),
    "https://lafamousboutique.com"
  );
  assert.equal(
    stallPublicUrl({
      subdomain: "lafamousboutique",
      customDomain: "lafamousboutique.com",
      customDomainWorking: false,
    }),
    "https://lafamousboutique.pixeocommerce.com"
  );
  assert.equal(
    stallPublicUrl({ subdomain: "demo", customDomain: null, customDomainWorking: false }),
    "https://demo.pixeocommerce.com"
  );
  assert.equal(
    stallPublicUrl({ subdomain: null, customDomain: null, customDomainWorking: false }),
    null
  );
});

test("matchesAdminStallSearch matches name, subdomain, owner, and custom domains", () => {
  const stall = {
    name: "La Famous Boutique",
    subdomain: "lafamous",
    owner_email: "owner@example.com",
    owner_name: "Samusi Sanni",
    custom_domain: "lafamousboutique.com",
    all_domains: ["lafamousboutique.com", "www.lafamousboutique.com"],
  };

  assert.equal(matchesAdminStallSearch(stall, ""), true);
  assert.equal(matchesAdminStallSearch(stall, "lafamousboutique.com"), true);
  assert.equal(matchesAdminStallSearch(stall, "WWW.LAFAMOUS"), true);
  assert.equal(matchesAdminStallSearch(stall, "samusi"), true);
  assert.equal(matchesAdminStallSearch(stall, "owner@example.com"), true);
  assert.equal(matchesAdminStallSearch(stall, "lafamous"), true);
  assert.equal(matchesAdminStallSearch(stall, "unrelated-shop.com"), false);
});

test("isFounderForStallOverride stays locked when founder env vars are unset or non-matching", () => {
  const prevEmails = process.env.STALL_FOUNDER_EMAILS;
  const prevIds = process.env.STALL_FOUNDER_USER_IDS;

  try {
    delete process.env.STALL_FOUNDER_EMAILS;
    delete process.env.STALL_FOUNDER_USER_IDS;

    assert.equal(
      isFounderForStallOverride({ id: "admin-1", email: "founder@example.com", is_admin: true }),
      false
    );

    process.env.STALL_FOUNDER_EMAILS = "founder@example.com";
    assert.equal(
      isFounderForStallOverride({ id: "admin-1", email: "founder@example.com", is_admin: true }),
      true
    );
    assert.equal(
      isFounderForStallOverride({ id: "admin-2", email: "other-admin@example.com", is_admin: true }),
      false
    );
    assert.equal(
      isFounderForStallOverride({ id: "user-1", email: "founder@example.com", is_admin: false }),
      false
    );

    delete process.env.STALL_FOUNDER_EMAILS;
    process.env.STALL_FOUNDER_USER_IDS = "founder-uid";
    assert.equal(
      isFounderForStallOverride({ id: "founder-uid", email: "any@example.com", is_admin: true }),
      true
    );
    assert.equal(
      isFounderForStallOverride({ id: "other-uid", email: "any@example.com", is_admin: true }),
      false
    );
  } finally {
    if (prevEmails === undefined) delete process.env.STALL_FOUNDER_EMAILS;
    else process.env.STALL_FOUNDER_EMAILS = prevEmails;
    if (prevIds === undefined) delete process.env.STALL_FOUNDER_USER_IDS;
    else process.env.STALL_FOUNDER_USER_IDS = prevIds;
  }
});

test("admin stalls route and page wire custom domain, Open stall, Edit label, and keep founder lock", () => {
  const root = process.cwd();
  const routeSrc = fs.readFileSync(path.join(root, "app/api/admin/stalls/route.ts"), "utf8");
  assert.match(routeSrc, /\.from\("store_domains"\)/);
  assert.match(routeSrc, /matchesAdminStallSearch/);
  assert.match(routeSrc, /isFounderForStallOverride/);
  assert.match(routeSrc, /public_url/);

  const pageSrc = fs.readFileSync(path.join(root, "app/admin/stalls/page.tsx"), "utf8");
  assert.doesNotMatch(pageSrc, /Edit this stall/);
  assert.doesNotMatch(pageSrc, />\s*Founder edit\s*<\/button>/);
  assert.match(pageSrc, /Open stall/);
  assert.match(pageSrc, /rel="noopener noreferrer"/);
  assert.match(pageSrc, /canFounderOverride/);
  assert.match(pageSrc, /s\.custom_domain/);
  assert.match(pageSrc, /s\.owner_name/);
  assert.match(pageSrc, /Search stalls, domains or emails\.\.\./);
});
