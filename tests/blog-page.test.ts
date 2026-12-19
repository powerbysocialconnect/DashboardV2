import test from "node:test";
import assert from "node:assert/strict";
import { withBlogPage } from "@/lib/themes/starterPages";
import { planHasBlog } from "@/lib/blog/plan";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import { pageAvailable } from "@/themes/groundwork/menu";

const LABELS = ["Work", "Contact", "About", "Services"];

test("the Blog page is added to a website only on a plan with the blog", () => {
  assert.deepEqual(withBlogPage(LABELS, true, "website-blog"), [...LABELS, "Blog"]);
  assert.deepEqual(withBlogPage(LABELS, true, "website-store-blog"), [...LABELS, "Blog"]);
  assert.deepEqual(withBlogPage(LABELS, true, "custom-site"), [...LABELS, "Blog"]);
  assert.deepEqual(withBlogPage(LABELS, true, "pro-site"), [...LABELS, "Blog"]);
  // Plain website plans get none, even when a theme lists it itself.
  assert.deepEqual(withBlogPage(LABELS, true, "starter-site"), LABELS);
  assert.deepEqual(withBlogPage([...LABELS, "Blog"], true, "starter-site"), LABELS);
  assert.deepEqual(withBlogPage(LABELS, true, null), LABELS);
  assert.deepEqual(withBlogPage(LABELS, true, "growth-site"), LABELS);
  // Shops are unchanged.
  assert.deepEqual(withBlogPage(LABELS, false, "pro"), LABELS);
  // Never twice.
  assert.deepEqual(withBlogPage([...LABELS, "Blog"], true, "website-blog"), [...LABELS, "Blog"]);
});

test("planHasBlog follows the plan's blog feature", () => {
  assert.equal(planHasBlog("website-blog"), true);
  assert.equal(planHasBlog("website-bookings-blog"), true);
  assert.equal(planHasBlog("starter-site"), false);
  assert.equal(planHasBlog(undefined), false);
});

function access(planName: string, isSiteMode: boolean, row: { id: string; is_published: boolean } | null) {
  const query: any = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
  return { client: { from: () => query } as any, isSiteMode, store: { id: "s1", current_plan_name: planName } };
}

test("blog addresses: shops always open, websites need the blog plan and a shown Blog page", async () => {
  assert.equal(await blogIsOpen(access("starter", false, null)), true);
  assert.equal(await blogIsOpen(access("starter-site", true, { id: "p", is_published: true })), false);
  assert.equal(await blogIsOpen(access("website-blog", true, { id: "p", is_published: true })), true);
  assert.equal(await blogIsOpen(access("website-blog", true, { id: "p", is_published: false })), false);
  assert.equal(await blogIsOpen(access("website-blog", true, { id: "p", is_published: false }), true), true);
  // A website from before the Blog page existed keeps its blog.
  assert.equal(await blogIsOpen(access("website-blog", true, null)), true);
});

test("Groundwork menu: Blog needs the plan, in the preview too, then the published page", () => {
  const published = new Set(["blog"]);
  assert.equal(pageAvailable("blog", { isEntry: false, isPreview: false, published, blog: true }), true);
  assert.equal(pageAvailable("blog", { isEntry: false, isPreview: false, published: new Set(), blog: true }), false);
  assert.equal(pageAvailable("blog", { isEntry: false, isPreview: true, published: new Set(), blog: true }), true);
  assert.equal(pageAvailable("blog", { isEntry: false, isPreview: true, published, blog: false }), false);
  assert.equal(pageAvailable("blog", { isEntry: false, isPreview: false, published }), false);
});
