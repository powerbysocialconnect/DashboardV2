import { test } from "node:test";
import assert from "node:assert/strict";
import { liveMenu } from "@/components/themes/dewe-skin-kit/menu";

type Page = { href: string; children?: Page[] };
const live = (href?: string) => !href?.startsWith("/#off");

test("a parent with a dead link stays while a child is live", () => {
  const menu: Page[] = [{ href: "/#off-best", children: [{ href: "/collections/all" }, { href: "/#off-routine" }] }];
  assert.deepEqual(liveMenu(menu, live), [{ href: "/#off-best", children: [{ href: "/collections/all" }] }]);
});

test("a dead parent with no live child is removed", () => {
  assert.deepEqual(liveMenu<Page>([{ href: "/#off-a", children: [{ href: "/#off-b" }] }, { href: "/#off-c" }], live), []);
});

test("a live parent with only dead children stays as a plain link", () => {
  assert.deepEqual(liveMenu<Page>([{ href: "/about", children: [{ href: "/#off-b" }] }], live), [{ href: "/about", children: [] }]);
});
