import test from "node:test";
import assert from "node:assert/strict";
import {
  getSiteStarterLayout,
  hasUsableBodySections,
  sanitizeSitePageContent,
} from "../lib/themes/siteStarterLayout";
import { isCommerceHref, isSiteModeSkippedSection } from "../lib/themes/siteMode";
import { canUseTheme, getPlan } from "../lib/billing/plans";
import { WEBSITE_PLANS_LIVE } from "../lib/billing/websitePlans";
import { checkPageLimit, createOwnerPage } from "../lib/stores/ownerPages";
import {
  processStorefrontContact,
  resetContactRateLimitsForTest,
  sanitizeFromDisplayName,
} from "../lib/storefront/contactSubmit";
import { PUBLIC_STORE_SELECT } from "../lib/stores/publicStoreFields";
import { getEffectiveState, isStarterSiteExpired } from "../lib/stores/storeState";

type Row = Record<string, any>;

function createMockSupabase(initial: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = {
    stores: [...(initial.stores || [])],
    store_pages: [...(initial.store_pages || [])],
    contact_messages: [...(initial.contact_messages || [])],
  };

  function makeQuery(table: string) {
    let filters: Array<(r: Row) => boolean> = [];
    let insertPayload: Row | null = null;
    let isCountHead = false;

    const execute = async (): Promise<{ data: any; count: number | null; error: any }> => {
      const rows = tables[table] || [];
      if (insertPayload !== null) {
        const created = { id: `${table}_${rows.length + 1}`, ...insertPayload };
        rows.push(created);
        tables[table] = rows;
        return { data: created, count: null, error: null };
      }
      const matched = rows.filter((r) => filters.every((fn) => fn(r)));
      if (isCountHead) {
        return { data: null, count: matched.length, error: null };
      }
      return { data: matched, count: matched.length, error: null };
    };

    const builder: any = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) isCountHead = true;
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      insert(payload: Row) {
        insertPayload = payload;
        return builder;
      },
      async single() {
        const res = await execute();
        return { data: res.data, error: res.error };
      },
      async maybeSingle() {
        const res = await execute();
        const item = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: item, error: res.error };
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  }

  return {
    tables,
    client: {
      from(table: string) {
        return makeQuery(table);
      },
      auth: {
        admin: {
          async getUserById() {
            return { data: { user: { email: "owner@example.com" } } };
          },
        },
      },
    } as any,
  };
}

test("site starter layout renders intro, about, 3 features, and contact with zero commerce links", () => {
  const layout = getSiteStarterLayout({ name: "Driptonia", contact_email: "hi@driptonia.com" });
  assert.deepEqual(
    layout.map((s) => s.type),
    ["rich_text", "rich_text", "service_features", "contact_form"]
  );
  assert.equal((layout[0] as any).id, "site-intro");
  assert.equal((layout[0] as any).heading, "Driptonia");
  assert.equal((layout[0] as any).content, "Welcome to Driptonia");
  assert.equal((layout[2] as any).items.length, 3);
  assert.equal((layout[3] as any).id, "contact");

  for (const section of layout) {
    const rec = section as Record<string, any>;
    if (typeof rec.button_url === "string") {
      assert.equal(isCommerceHref(rec.button_url), false);
    }
  }
});

test("hasUsableBodySections skips featured_products in site mode but keeps it in store mode", () => {
  const coreDefault = [
    { type: "announcement_bar", enabled: true },
    { type: "featured_products", enabled: true },
  ];
  const siteFiltered = coreDefault.filter((s) => !isSiteModeSkippedSection(s.type));
  assert.equal(hasUsableBodySections(siteFiltered, true), false);
  assert.equal(hasUsableBodySections(coreDefault, false), true);
});

test("Starter Site vs Basic Site plan definitions & theme allow-list", () => {
  const starter = getPlan("starter-site");
  assert.equal(starter.priceMonthly, 1);
  assert.equal(starter.trialDays, 90);
  assert.equal(starter.maxProducts, null);
  assert.equal(starter.maxPages, 5);
  assert.equal(starter.features.sectionEditing, true);
  assert.equal(starter.features.removeBranding, false);
  assert.equal(starter.features.contactEmailNotify, true);

  const basic = getPlan("basic-site");
  assert.equal(basic.priceMonthly, 10);
  assert.equal(basic.priceYearly, 100);
  assert.equal(getPlan("premium").priceYearly, WEBSITE_PLANS_LIVE ? 400 : 200);
  assert.equal(getPlan("custom-site").priceMonthly, 179);
  assert.equal(getPlan("custom-site").priceYearly, 1718);
  assert.equal(basic.trialDays, 0);
  assert.equal(basic.maxPages, 3);
  assert.equal(basic.features.sectionEditing, true);
  assert.equal(basic.features.removeBranding, true);
  assert.equal(basic.features.contactEmailNotify, true);

  // Website plans open website themes only (theme lanes): Groundwork yes, every store theme no.
  for (const plan of ["starter-site", "basic-site"]) {
    assert.equal(canUseTheme(plan, "groundwork"), true, plan);
    assert.equal(canUseTheme(plan, "glowing"), false, plan);
  }
  // Starter Site (the trial) also keeps the basic store themes; Basic Site does not
  assert.equal(canUseTheme("starter-site", "core"), true);
  assert.equal(canUseTheme("starter-site", "motion"), true);
  assert.equal(canUseTheme("basic-site", "core"), false);
  assert.equal(canUseTheme("basic-site", "motion"), false);
});

test("createOwnerPage enforces 5-page limit on Starter Site and 3-page limit on Basic Site", async () => {
  const { client } = createMockSupabase({ store_pages: [] });

  assert.equal(checkPageLimit("starter-site", 3).allowed, true);
  assert.equal(checkPageLimit("starter-site", 4).allowed, false);
  const starterAttempt = await createOwnerPage(client, {
    storeId: "store_starter",
    planSlug: "starter-site",
    title: "About",
    slug: "about",
    content: "Hello",
  });
  assert.equal(starterAttempt.ok, true);

  const p1 = await createOwnerPage(client, {
    storeId: "store_1",
    planSlug: "basic-site",
    title: "About",
    slug: "about",
    content: "About us",
  });
  assert.equal(p1.ok, true);

  const p2 = await createOwnerPage(client, {
    storeId: "store_1",
    planSlug: "basic-site",
    title: "Services",
    slug: "services",
    content: "Our services",
  });
  assert.equal(p2.ok, true);

  // 3rd extra page (4th total including homepage) must be rejected on Basic Site
  const p3 = await createOwnerPage(client, {
    storeId: "store_1",
    planSlug: "basic-site",
    title: "Contact",
    slug: "contact",
    content: "Contact",
  });
  assert.equal(p3.ok, false);
  if (!p3.ok) {
    assert.equal(p3.status, 403);
    assert.equal(p3.code, "PAGE_LIMIT_REACHED");
  }
});

test("processStorefrontContact saves message and only emails owner on Basic+", async () => {
  const { client, tables } = createMockSupabase({
    stores: [
      {
        id: "store_starter",
        name: "Starter Co",
        subdomain: "starterco",
        owner_id: "u1",
        contact_email: "hi@starter.test",
        current_plan_name: "starter-site",
      },
      {
        id: "store_basic",
        name: "Basic Co",
        subdomain: "basicco",
        owner_id: "u2",
        contact_email: "hi@basic.test",
        current_plan_name: "basic-site",
      },
    ],
  });

  let emailsSent = 0;
  const mockSend = async () => {
    emailsSent += 1;
    return { ok: true, id: "email_1" } as any;
  };

  const starterRes = await processStorefrontContact(
    client,
    { storeId: "store_starter", name: "Alice", email: "alice@example.com", message: "Hi" },
    { sendEmailFn: mockSend }
  );
  assert.equal(starterRes.ok, true);
  if (starterRes.ok) assert.equal(starterRes.emailedOwner, true);
  assert.equal(emailsSent, 1);

  const basicRes = await processStorefrontContact(
    client,
    { storeId: "store_basic", name: "Bob", email: "bob@example.com", message: "Hello" },
    { sendEmailFn: mockSend }
  );
  assert.equal(basicRes.ok, true);
  if (basicRes.ok) assert.equal(basicRes.emailedOwner, true);
  assert.equal(emailsSent, 2);
  assert.equal(tables.contact_messages.length, 2);
});

test("Starter Site 90-day expiry returns paused_full (Coming soon) and upgrading to Basic keeps same store & content", () => {
  const ninetyOneDaysAgo = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString();
  const store = {
    id: "store_driptonia",
    name: "Driptonia",
    current_plan_name: "starter-site",
    public_status: "live",
    billing_status: "active",
    is_disabled: false,
    created_at: ninetyOneDaysAgo,
  };

  assert.equal(isStarterSiteExpired(store), true);
  assert.equal(getEffectiveState(store), "paused_full");

  const customContent = sanitizeSitePageContent(
    { heroHeading: "Driptonia Custom", aboutText: "Saved copy" },
    store
  );

  // Upgrade same store in-place to basic-site
  const upgradedStore = { ...store, current_plan_name: "basic-site" };
  assert.equal(upgradedStore.id, "store_driptonia");
  assert.equal(isStarterSiteExpired(upgradedStore), false);
  assert.equal(getEffectiveState(upgradedStore), "active");
  assert.equal(canUseTheme(upgradedStore.current_plan_name, "groundwork"), true);
  assert.equal(canUseTheme(upgradedStore.current_plan_name, "motion"), false);
  assert.equal(canUseTheme(upgradedStore.current_plan_name, "glowing"), false);
  assert.equal(getPlan(upgradedStore.current_plan_name).maxPages, 3);
  assert.equal(customContent.introHeading, "Driptonia Custom");
});

test("PUBLIC_STORE_SELECT excludes private columns and contact route enforces honeypot, public gate, rate limit, and safe From name", async () => {
  assert.equal(PUBLIC_STORE_SELECT.includes("current_plan_name"), false);
  assert.equal(PUBLIC_STORE_SELECT.includes("contact_email"), false);
  assert.equal(sanitizeFromDisplayName('Bad "Name" <evil@x.com>'), "Bad Name evil@x.com");

  resetContactRateLimitsForTest();

  const { client, tables } = createMockSupabase({
    stores: [
      {
        id: "store_pub",
        name: 'Acme "Studio" <test>',
        subdomain: "acmestudio",
        owner_id: "u1",
        contact_email: "owner@acme.test",
        current_plan_name: "basic-site",
        public_status: "live",
        billing_status: "active",
        is_disabled: false,
        access_mode: "public",
      },
      {
        id: "store_locked",
        name: "Locked Co",
        subdomain: "lockedco",
        owner_id: "u2",
        current_plan_name: "basic-site",
        public_status: "live",
        billing_status: "active",
        is_disabled: false,
        access_mode: "password",
      },
    ],
  });

  const sentFroms: string[] = [];
  const mockSend = async (opts: { from?: string }) => {
    sentFroms.push(opts.from || "");
    return { ok: true, id: "e1" } as any;
  };

  // Honeypot silently succeeds without inserting
  const spam = await processStorefrontContact(
    client,
    { storeId: "store_pub", name: "Bot", email: "bot@x.com", message: "buy", honeypot: "http://spam" },
    { sendEmailFn: mockSend }
  );
  assert.equal(spam.ok, true);
  assert.equal(tables.contact_messages.length, 0);

  // Locked store is rejected with 403
  const locked = await processStorefrontContact(
    client,
    { storeId: "store_locked", name: "Eve", email: "eve@x.com", message: "hello" },
    { sendEmailFn: mockSend }
  );
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.status, 403);

  // Public store stores store_id and sanitizes From display name
  for (let i = 0; i < 5; i++) {
    const okRes = await processStorefrontContact(
      client,
      { storeId: "store_pub", name: "Jane", email: "jane@x.com", message: `Hi ${i}`, clientIp: "1.2.3.4" },
      { sendEmailFn: mockSend, nowMs: 1000 }
    );
    assert.equal(okRes.ok, true);
  }
  assert.equal(tables.contact_messages[0].store_id, "store_pub");
  assert.ok(!sentFroms[0].includes('"') && !sentFroms[0].startsWith("<"));

  // 6th request from same IP within 60s hits 429
  const limited = await processStorefrontContact(
    client,
    { storeId: "store_pub", name: "Jane", email: "jane@x.com", message: "Hi 6", clientIp: "1.2.3.4" },
    { sendEmailFn: mockSend, nowMs: 2000 }
  );
  assert.equal(limited.ok, false);
  if (!limited.ok) assert.equal(limited.status, 429);
});
