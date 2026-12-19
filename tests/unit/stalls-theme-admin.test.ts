import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
  applyThemeCatalogUpdate,
  buildAdminThemeList,
  parseThemeUpdate,
} from "@/lib/stalls/themeCatalogAdmin";

type Row = { theme_code: string; price_tier: string | null; included_in_plus: boolean; pro_only: boolean };

/** Minimal in-memory stand-in for the Supabase client, covering only the calls the admin code makes. */
function fakeAdmin(opts: { failAudit?: boolean } = {}) {
  const catalog = new Map<string, Row>();
  const audit: Array<Record<string, unknown>> = [];
  const client = {
    from(table: string) {
      if (table === "stall_theme_catalog") {
        return {
          select: () => {
            const result = { data: [...catalog.values()], error: null } as { data: Row[]; error: null };
            return Object.assign(Promise.resolve(result), {
              eq: (_c: string, code: string) => ({ maybeSingle: async () => ({ data: catalog.get(code) ?? null, error: null }) }),
            });
          },
          upsert: async (row: Row) => {
            catalog.set(row.theme_code, { theme_code: row.theme_code, price_tier: row.price_tier, included_in_plus: row.included_in_plus, pro_only: row.pro_only });
            return { error: null };
          },
          delete: () => ({ eq: async (_c: string, code: string) => (catalog.delete(code), { error: null }) }),
        };
      }
      if (table === "stall_theme_catalog_audit") {
        return {
          insert: async (row: Record<string, unknown>) => {
            if (opts.failAudit) return { error: { code: "XX" } };
            audit.push(row);
            return { error: null };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { client: client as never, catalog, audit };
}

test("theme list: Pro-only and starter themes are not sellable or editable", () => {
  const list = buildAdminThemeList([]);
  const editorial = list.find((t) => t.code === "editorial-lookbook")!;
  assert.equal(editorial.sellable, false);
  assert.equal(editorial.editable, false);
  assert.equal(editorial.priceTier, null);
  assert.ok(editorial.lockedReason);
  assert.equal(list.find((t) => t.code === "replay-rack")!.editable, false);
  const mochi = list.find((t) => t.code === "mochi-cat")!;
  assert.equal(mochi.sellable, true);
  assert.equal(mochi.editable, true);
  assert.equal(mochi.prices.find((p) => p.currency === "GBP")!.minor, 299);
});

test("theme list: an admin override changes the price level and is flagged", () => {
  const list = buildAdminThemeList([{ theme_code: "mochi-cat", price_tier: "499", included_in_plus: false, pro_only: false }]);
  const mochi = list.find((t) => t.code === "mochi-cat")!;
  assert.equal(mochi.priceTier, "499");
  assert.equal(mochi.includedInPlus, false);
  assert.equal(mochi.overridden, true);
});

test("parseThemeUpdate rejects bad levels and missing flags", () => {
  assert.equal(parseThemeUpdate(null).ok, false);
  assert.equal(parseThemeUpdate({ priceTier: "399", includedInPlus: true }).ok, false);
  assert.equal(parseThemeUpdate({ priceTier: "199" }).ok, false);
  assert.deepEqual(parseThemeUpdate({ priceTier: "199", includedInPlus: false }), {
    ok: true,
    value: { priceTier: "199", includedInPlus: false },
  });
  assert.deepEqual(parseThemeUpdate({ reset: true }), { ok: true, value: { reset: true } });
});

test("update writes the override and one audit row with old and new values", async () => {
  const { client, catalog, audit } = fakeAdmin();
  const result = await applyThemeCatalogUpdate(client, "admin-1", "Mochi-Cat", { priceTier: "199", includedInPlus: false });
  assert.equal(result.ok, true);
  assert.equal(catalog.get("mochi-cat")!.price_tier, "199");
  assert.equal(audit.length, 1);
  assert.equal(audit[0].admin_id, "admin-1");
  assert.equal(audit[0].action, "update");
  assert.equal(audit[0].old_value, null);
  assert.equal((audit[0].new_value as Row).price_tier, "199");
});

test("reset removes the override and is audited", async () => {
  const { client, catalog, audit } = fakeAdmin();
  await applyThemeCatalogUpdate(client, "admin-1", "mochi-cat", { priceTier: "499", includedInPlus: true });
  const reset = await applyThemeCatalogUpdate(client, "admin-1", "mochi-cat", { reset: true });
  assert.equal(reset.ok, true);
  assert.equal(catalog.has("mochi-cat"), false);
  assert.equal(audit.length, 2);
  assert.equal(audit[1].action, "reset");
  assert.equal((audit[1].old_value as Row).price_tier, "499");
});

test("a Pro-only or starter theme cannot be switched to sellable", async () => {
  const { client, catalog, audit } = fakeAdmin();
  const pro = await applyThemeCatalogUpdate(client, "admin-1", "editorial-lookbook", { priceTier: "199", includedInPlus: true });
  assert.deepEqual([pro.ok, !pro.ok && pro.status], [false, 409]);
  const starter = await applyThemeCatalogUpdate(client, "admin-1", "replay-rack", { priceTier: "199", includedInPlus: false });
  assert.deepEqual([starter.ok, !starter.ok && starter.status], [false, 409]);
  assert.equal(catalog.size, 0);
  assert.equal(audit.length, 0);
});

test("an unknown theme is a 404", async () => {
  const { client } = fakeAdmin();
  const r = await applyThemeCatalogUpdate(client, "admin-1", "made-up", { priceTier: "199", includedInPlus: false });
  assert.deepEqual([r.ok, !r.ok && r.status], [false, 404]);
});

test("if the audit write fails the change is rolled back", async () => {
  const { client, catalog } = fakeAdmin({ failAudit: true });
  const r = await applyThemeCatalogUpdate(client, "admin-1", "mochi-cat", { priceTier: "499", includedInPlus: false });
  assert.equal(r.ok, false);
  assert.equal(catalog.has("mochi-cat"), false);
});

test("PATCH route: non-admins are refused before anything is written", async () => {
  let wrote = false;
  mock.module("@/lib/domains/auth", {
    namedExports: {
      requireAdminUser: async () => {
        throw Object.assign(new Error("Forbidden"), { status: 403 });
      },
      domainErrorResponse: (err: { status?: number; message?: string }) =>
        new Response(JSON.stringify({ error: err.message }), { status: err.status ?? 500 }),
    },
  });
  mock.module("@/lib/supabase/server", {
    namedExports: {
      createAdminClient: () => {
        wrote = true;
        return {};
      },
    },
  });
  const { PATCH } = await import("@/app/api/admin/stalls/themes/[code]/route");
  const res = await PATCH(
    new Request("http://x/api", { method: "PATCH", body: JSON.stringify({ priceTier: "199", includedInPlus: false }) }) as never,
    { params: Promise.resolve({ code: "mochi-cat" }) }
  );
  assert.equal(res.status, 403);
  assert.equal(wrote, false);
  mock.reset();
});
