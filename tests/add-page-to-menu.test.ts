import test from "node:test";
import assert from "node:assert/strict";
import { addPageToMenu } from "@/lib/dashboard/menusClient";

type Call = { url: string; method: string; body?: any };

/** A tiny fake menus API behind a stubbed fetch. */
function stubApi(opts: { menus?: any[]; createStatus?: number; itemStatus?: number } = {}) {
  const calls: Call[] = [];
  const state = { menus: (opts.menus ?? []).map((m) => ({ ...m, items: [...(m.items ?? [])] })) };
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    if (method === "GET") return json({ menus: state.menus });
    if (/\/menus$/.test(url) && method === "POST") {
      if (opts.createStatus && opts.createStatus >= 400) return json({ error: "We could not set up this menu, so nothing on your store was changed. Please try again." }, opts.createStatus);
      const menu = { id: "m-new", title: body.title, location: body.location, items: [] };
      state.menus.push(menu);
      return json({ menu }, 201);
    }
    if (/\/items$/.test(url) && method === "POST") {
      if (opts.itemStatus && opts.itemStatus >= 400) return json({ error: "nope" }, opts.itemStatus);
      const menu = state.menus.find((m) => url.includes(`/menus/${m.id}/`));
      menu.items.push({ id: `i${menu.items.length}`, parentId: null, label: body.label, linkType: body.linkType, targetId: body.targetId });
      return json({ success: true }, 201);
    }
    throw new Error(`unexpected ${method} ${url}`);
  };
  return { calls, state };
}

const page = { id: "p1", title: "Delivery" };

test("no menu yet: creates it, then adds the page, and never touches the old flags", async () => {
  const { calls, state } = stubApi();
  const res = await addPageToMenu("s1", "header", page);
  assert.equal(res.ok, true);
  assert.ok(calls.some((c) => c.method === "POST" && /\/menus$/.test(c.url)));
  assert.ok(!calls.some((c) => c.method === "PATCH"), "no flag PATCH");
  assert.equal(state.menus[0].items.length, 1);
});

test("a menu that already seeded the page is not added twice", async () => {
  const { calls } = stubApi({ menus: [{ id: "m1", title: "Header menu", location: "header", items: [{ id: "i1", parentId: null, label: "Delivery", linkType: "page", targetId: "p1" }] }] });
  const res = await addPageToMenu("s1", "header", page);
  assert.equal(res.ok, true);
  assert.equal(res.already, true);
  assert.ok(!calls.some((c) => c.method === "POST"));
});

test("clicking twice adds the page once", async () => {
  const { state } = stubApi();
  await addPageToMenu("s1", "header", page);
  const second = await addPageToMenu("s1", "header", page);
  assert.equal(second.already, true);
  assert.equal(state.menus[0].items.length, 1);
});

test("when the menu cannot be created the owner gets a plain error and nothing else is called", async () => {
  const { calls } = stubApi({ createStatus: 500 });
  const res = await addPageToMenu("s1", "footer", page);
  assert.equal(res.ok, false);
  assert.match(res.error ?? "", /nothing on your store was changed/);
  assert.ok(!calls.some((c) => /\/items$/.test(c.url) || c.method === "PATCH"));
});

test("when adding the item fails the owner sees an error", async () => {
  stubApi({ menus: [{ id: "m1", title: "Header menu", location: "header", items: [] }], itemStatus: 500 });
  const res = await addPageToMenu("s1", "header", page);
  assert.equal(res.ok, false);
  assert.ok(res.error);
});
