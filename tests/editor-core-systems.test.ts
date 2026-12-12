import test from "node:test";
import assert from "node:assert/strict";
import { validateMenuItemsTree, deleteStoreMenu, replaceStoreMenuAtomic } from "../lib/menus/menuService";
import { buildResolvedMenuItems } from "../lib/menus/resolveStoreMenus";
import { filterSectionFields } from "../lib/themes/fieldFiltering";
import {
  discardStoreThemeDraftPayload,
  publishStoreThemeDraftPayload,
  saveStoreThemeDraftPayload,
} from "../lib/themes/themeConfigService";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ThemeFieldDefinition } from "../lib/themes/types";

test("validateMenuItemsTree accepts valid 2-level tree and rejects depth 3 or unsafe URLs", () => {
  const valid = validateMenuItemsTree([
    {
      label: "Shop",
      linkType: "custom",
      targetUrl: "/collections/all",
      children: [
        {
          label: "About",
          linkType: "page",
          targetId: "11111111-1111-4111-8111-111111111111",
        },
      ],
    },
  ]);
  assert.equal(valid.ok, true);

  const depth3 = validateMenuItemsTree([
    {
      label: "L1",
      linkType: "custom",
      targetUrl: "/",
      children: [
        {
          label: "L2",
          linkType: "custom",
          targetUrl: "/",
          children: [{ label: "L3", linkType: "custom", targetUrl: "/" }],
        },
      ],
    },
  ]);
  assert.equal(depth3.ok, false);

  const unsafe = validateMenuItemsTree([
    { label: "Bad", linkType: "custom", targetUrl: "javascript:alert(1)" },
  ]);
  assert.equal(unsafe.ok, false);
});

test("buildResolvedMenuItems treats missing category slug as targetMissing", () => {
  const rows = [
    {
      id: "c1",
      menu_id: "m1",
      parent_id: null,
      label: "No Slug Cat",
      link_type: "category" as const,
      target_id: "cat-no-slug",
      target_url: null,
      open_in_new_tab: false,
      position: 0,
    },
    {
      id: "c2",
      menu_id: "m1",
      parent_id: null,
      label: "Good Cat",
      link_type: "category" as const,
      target_id: "cat-ok",
      target_url: null,
      open_in_new_tab: false,
      position: 1,
    },
  ];
  const lookup = {
    pages: new Map(),
    categories: new Map([
      ["cat-no-slug", { slug: null, active: true }],
      ["cat-ok", { slug: "serums", active: true }],
    ]),
    products: new Map(),
  };

  const storefront = buildResolvedMenuItems(rows, lookup, { omitMissing: true });
  assert.equal(storefront.length, 1);
  assert.equal(storefront[0].resolvedHref, "/collections/serums");

  const dashboard = buildResolvedMenuItems(rows, lookup, { omitMissing: false });
  assert.equal(dashboard[0].targetMissing, true);
  assert.equal(dashboard[0].missingReason, "Category missing");
});

test("filterSectionFields never hides required fields in Simple mode", () => {
  const fields: ThemeFieldDefinition[] = [
    { key: "anchorId", label: "Jump link", type: "text", level: "advanced", required: true },
    { key: "customCss", label: "Custom CSS", type: "text", level: "advanced", required: false },
  ];
  const res = filterSectionFields(fields, {}, "simple");
  assert.deepEqual(
    res.visible.map((f) => f.key),
    ["anchorId"]
  );
  assert.equal(res.hiddenAdvancedCount, 1);
});

test("deleteStoreMenu returns 400 for header/footer and 200 for custom menus", async () => {
  let deleted = false;
  const makeClient = (location: "header" | "footer" | "custom") =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "m1", store_id: "s1", handle: location, location },
                error: null,
              }),
            }),
          }),
        }),
        delete: () => ({
          eq: () => ({
            eq: async () => {
              deleted = true;
              return { error: null };
            },
          }),
        }),
      }),
    }) as unknown as SupabaseClient;

  const r1 = await deleteStoreMenu(makeClient("header"), { storeId: "s1", menuId: "m1" });
  assert.equal(r1.ok, false);
  if (!r1.ok) assert.equal(r1.status, 400);

  const r2 = await deleteStoreMenu(makeClient("footer"), { storeId: "s1", menuId: "m1" });
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.status, 400);

  const r3 = await deleteStoreMenu(makeClient("custom"), { storeId: "s1", menuId: "m1" });
  assert.equal(r3.ok, true);
  assert.equal(deleted, true);
});

test("replaceStoreMenuAtomic rejects missing/non-array items with 400 without touching DB", async () => {
  let dbTouched = false;
  const mockClient = {
    from: () => {
      dbTouched = true;
      throw new Error("should not query DB when items is missing");
    },
    rpc: () => {
      dbTouched = true;
      throw new Error("should not call RPC when items is missing");
    },
  } as unknown as SupabaseClient;

  const res = await replaceStoreMenuAtomic(mockClient, {
    storeId: "s1",
    menuId: "m1",
    title: "Renamed only",
    items: undefined,
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 400);
  assert.equal(dbTouched, false);
});

test("draft save isolates live theme and stores.logo_url; publish promotes and clears draft; discard clears draft", async () => {
  const db: {
    store: {
      id: string;
      owner_id: string;
      subdomain: string;
      logo_url: string | null;
      current_plan_name: string;
      public_status: string;
    };
    config: Record<string, unknown>;
    logs: unknown[];
  } = {
    store: {
      id: "store-1",
      owner_id: "user-1",
      subdomain: "demo-draft",
      logo_url: "https://example.com/live-logo.png",
      current_plan_name: "premium-store",
      public_status: "active",
    },
    config: {
      id: "cfg-1",
      store_id: "store-1",
      theme_code: "core",
      theme_settings: { themeCode: "core", version: 1, tokens: {}, sections: {} },
      homepage_layout: [],
      draft_theme_code: null,
      draft_theme_settings: null,
      draft_homepage_layout: null,
      draft_updated_at: null,
      published_at: null,
    },
    logs: [],
  };

  const mockAdmin = {
    from: (table: string) => {
      if (table === "stores") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...db.store }, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: async () => {
              Object.assign(db.store, patch);
              return { error: null };
            },
          }),
        };
      }
      if (table === "store_theme_configs") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...db.config }, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: async () => {
              Object.assign(db.config, patch);
              return { error: null };
            },
          }),
        };
      }
      if (table === "store_audit_logs" || table === "store_events") {
        return {
          insert: async (row: unknown) => {
            db.logs.push(row);
            return { error: null };
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
        }),
        insert: async () => ({ error: null }),
      };
    },
  } as unknown as SupabaseClient;

  // 1. Save draft with a new logo URL -> live logo and published theme_settings must NOT change
  const draftRes = await saveStoreThemeDraftPayload(mockAdmin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: true,
    themeCode: "core",
    tokens: {},
    sections: {},
    logoUrl: "https://example.com/draft-logo.png",
  });
  assert.equal(draftRes.ok, true);
  assert.equal(db.store.logo_url, "https://example.com/live-logo.png");
  // The logo is not part of a theme draft
  assert.equal(
    (db.config.draft_theme_settings as Record<string, unknown>).logoUrl,
    undefined
  );

  // 2. Discard draft clears draft_* while keeping live store intact
  const discardRes = await discardStoreThemeDraftPayload(mockAdmin, "store-1");
  assert.equal(discardRes.ok, true);
  assert.equal(db.config.draft_theme_settings, null);
  assert.equal(db.store.logo_url, "https://example.com/live-logo.png");

  // 3. Save draft again, then publish -> clears draft_* and leaves the store logo alone
  await saveStoreThemeDraftPayload(mockAdmin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: true,
    themeCode: "core",
    tokens: {},
    sections: {},
    logoUrl: "https://example.com/published-logo.png",
  });
  const pubRes = await publishStoreThemeDraftPayload(mockAdmin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: true,
  });
  assert.equal(pubRes.ok, true);
  assert.equal(db.store.logo_url, "https://example.com/live-logo.png");
  assert.equal(db.config.draft_theme_settings, null);
  assert.ok(db.config.published_at);
});
