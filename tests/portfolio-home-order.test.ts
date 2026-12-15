import test from "node:test";
import assert from "node:assert/strict";
import theme from "@/themes/groundwork/definition";
import { DEFAULT_HOME_ORDER, homePartOrder } from "@/themes/groundwork/homeOrder";
import { extractStoredSectionOrder, orderThemeSections } from "@/lib/themes/sectionOrder";
import { resolvePreviewDraft } from "@/lib/themes/previewDraft";

const DEFAULT = ["hero", "clients", "about_intro", "selected_work", "services", "band", "reviews", "latest_posts", "cta"];

/** Section ids the storefront passes to the Portfolio layout, in the order the owner saved. */
function homeIdsFor(order: string[]): string[] {
  return resolvePreviewDraft(theme, { tokens: {}, sections: {}, order }, true).sections.map((s) => String(s.id));
}

test("with no saved order the Home page keeps its original order", () => {
  assert.deepEqual(DEFAULT_HOME_ORDER, DEFAULT);
  assert.deepEqual(homePartOrder(undefined), DEFAULT);
  assert.deepEqual(homePartOrder([]), DEFAULT);
});

test("the definition's own default order matches the Home page default", () => {
  const ordered = orderThemeSections(theme).map((s) => s.id);
  const homeOnly = ordered.filter((id) => DEFAULT.includes(id));
  assert.deepEqual(homeOnly, DEFAULT);
});

test("moving Selected work below Services is followed", () => {
  const moved = ["hero", "clients", "about_intro", "services", "selected_work", "band", "reviews", "latest_posts", "cta"];
  assert.deepEqual(homePartOrder(moved), moved);
});

test("the introduction and the contact box can move too", () => {
  const moved = ["cta", "services", "hero", "reviews", "about_intro", "clients", "band", "selected_work", "latest_posts"];
  assert.deepEqual(homePartOrder(moved), moved);
});

test("unknown and repeated ids are ignored and missing parts keep their default place", () => {
  const requested = ["band", "header", "footer", "band", "about_page", "services", 42, null];
  assert.deepEqual(homePartOrder(requested), ["band", "services", "hero", "clients", "about_intro", "selected_work", "reviews", "latest_posts", "cta"]);
});

test("a saved order from the editor reaches the Home page in that order", () => {
  const saved = ["hero", "clients", "about_intro", "services", "selected_work", "band", "reviews", "latest_posts", "cta"];
  assert.deepEqual(homePartOrder(homeIdsFor(saved)), saved);
});

test("a saved order on the published store reaches the Home page in that order", () => {
  const saved = ["cta", "hero", "clients", "about_intro", "selected_work", "services", "band", "reviews", "latest_posts"];
  const order = extractStoredSectionOrder(theme, { sectionOrder: saved }, null);
  const layout = orderThemeSections(theme, order).map((s) => s.id);
  assert.deepEqual(homePartOrder(layout), saved);
});

test("every Home part is always in the order, and HomePage decides what shows", () => {
  // The order lists every part, even ones the owner turned off; HomePage decides what shows.
  const order = homePartOrder(["services", "hero"]);
  assert.equal(order.length, DEFAULT.length);
  assert.ok(order.every((id) => DEFAULT.includes(id)));
});
