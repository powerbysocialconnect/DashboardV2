import test from "node:test";
import assert from "node:assert/strict";
import theme from "@/themes/groundwork/definition";
import { defaultContent } from "@/themes/groundwork/content";
import { DEFAULT_HOME_ORDER } from "@/themes/groundwork/homeOrder";
import { isPortfolioSection } from "@/themes/groundwork/sections";
import { loadLatestPosts, type PostSummary } from "@/lib/blog/loadPosts";
import {
  LATEST_POSTS_NOTE_EMPTY,
  LATEST_POSTS_NOTE_NONE_CHOSEN,
  latestPostCount,
  latestPostsAllowed,
  latestPostsSettings,
  latestPostsSpans,
  latestPostsView,
} from "@/lib/blog/latestPosts";
import { sampleSummaries } from "@/lib/blog/samplePosts";
import { blogLinkTarget } from "@/lib/blog/blogLinkTarget";

type Row = Record<string, any>;

/** A tiny stand-in for the database client: it really applies the filters the loader asks for. */
function fakeClient(posts: Row[]) {
  const builder = (rows: Row[]) => {
    let out = rows;
    const b: any = {
      select: () => b,
      eq: (col: string, v: unknown) => ((out = out.filter((r) => r[col] === v)), b),
      in: (col: string, vs: unknown[]) => ((out = out.filter((r) => vs.includes(r[col]))), b),
      not: (col: string, op: string, v: unknown) => ((out = out.filter((r) => (op === "is" && v === null ? r[col] !== null : true))), b),
      lte: (col: string, v: string) => ((out = out.filter((r) => r[col] <= v)), b),
      order: (col: string, o: { ascending: boolean }) => (
        (out = [...out].sort((a, c) => (a[col] < c[col] ? -1 : a[col] > c[col] ? 1 : 0) * (o.ascending ? 1 : -1))), b
      ),
      limit: (n: number) => ((out = out.slice(0, n)), b),
      then: (resolve: (v: unknown) => void) => resolve({ data: out, error: null }),
    };
    return b;
  };
  return { from: (table: string) => builder(table === "blog_posts" ? posts : []) } as any;
}

const NOW = new Date("2026-12-15T12:00:00Z");
const post = (slug: string, status: string, publishedAt: string | null): Row => ({
  id: slug, store_id: "s1", title: slug, slug, summary: "", cover_url: "", cover_alt: "", category_id: null,
  author_name: "", status, published_at: publishedAt, body_html: "<p>x</p>",
});

test("Latest posts shows published posts only, newest first, never drafts or posts not yet due", async () => {
  const client = fakeClient([
    post("old", "published", "2026-11-01T00:00:00Z"),
    post("draft", "draft", "2026-12-10T00:00:00Z"),
    post("draft-no-date", "draft", null),
    post("future", "scheduled", "2026-12-20T00:00:00Z"),
    post("new", "published", "2026-12-14T00:00:00Z"),
    post("other-site", "published", "2026-12-14T00:00:00Z"),
  ].map((r) => (r.slug === "other-site" ? { ...r, store_id: "s2" } : r)));
  const got = await loadLatestPosts(client, "s1", 6, NOW);
  assert.deepEqual(got.map((p) => p.slug), ["new", "old"]);
});

test("the typed number is 1 to 12, 3 by default, and old saved 3 or 6 still work", async () => {
  assert.equal(latestPostCount(undefined), 3);
  assert.equal(latestPostCount("3"), 3);
  assert.equal(latestPostCount("6"), 6);
  assert.equal(latestPostCount(5), 5);
  assert.equal(latestPostCount(1), 1);
  assert.equal(latestPostCount(0), 1);
  assert.equal(latestPostCount(99), 12);
  assert.equal(latestPostCount(-4), 1);
  assert.equal(latestPostCount(4.9), 4);
  assert.equal(latestPostCount("abc"), 3);
  assert.equal(latestPostCount(""), 3);
  const rows = Array.from({ length: 15 }, (_, i) => post(`p${i}`, "published", `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
  assert.equal((await loadLatestPosts(fakeClient(rows), "s1", 12, NOW)).length, 12);
});

test("every count from 1 to 12 gets a planned card layout", () => {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  assert.deepEqual(latestPostsSpans(1), [6]);
  assert.deepEqual(latestPostsSpans(2), [3, 3]);
  assert.deepEqual(latestPostsSpans(3), [2, 2, 2]);
  assert.deepEqual(latestPostsSpans(4), [3, 3, 3, 3]);
  assert.deepEqual(latestPostsSpans(5), [2, 2, 2, 3, 3]);
  assert.deepEqual(latestPostsSpans(7), [2, 2, 2, 2, 2, 2, 6]);
  for (let n = 1; n <= 12; n++) {
    const spans = latestPostsSpans(n);
    assert.equal(spans.length, n);
    // rows are filled exactly: the spans add up to whole rows of 6 columns
    assert.equal(sum(spans) % 6, 0, `n=${n}`);
  }
});

test("Choose posts: the owner's list in the owner's order; posts no longer published are skipped", () => {
  const base = { setting: 3, planName: "website-blog", isPreview: false, order: "chosen" };
  const got = latestPostsView({ ...base, posts: real, chosen: ["a", "d", "b"] });
  assert.deepEqual(got.posts.map((p) => p.slug), ["a", "d", "b"]);
  // a chosen id that is not in the published list (a draft or deleted post) never shows
  assert.deepEqual(latestPostsView({ ...base, posts: real, chosen: ["draft-id", "c"] }).posts.map((p) => p.slug), ["c"]);
  // the typed number does not cut a hand-picked list
  assert.equal(latestPostsView({ ...base, setting: 1, posts: real, chosen: ["a", "b", "c"] }).posts.length, 3);
  // nothing chosen: newest posts show, and the editor says so
  assert.deepEqual(latestPostsView({ ...base, posts: real, chosen: [] }).posts.map((p) => p.slug), ["d", "c", "b"]);
  const editor = latestPostsView({ ...base, isPreview: true, planName: undefined, posts: real, chosen: [] });
  assert.equal(editor.note, LATEST_POSTS_NOTE_NONE_CHOSEN);
  // newest first ignores any chosen list
  assert.deepEqual(latestPostsView({ ...base, order: "newest", posts: real, chosen: ["a"] }).posts.map((p) => p.slug), ["d", "c", "b"]);
});

test("the live page reads the section settings from the saved home sections", () => {
  assert.deepEqual(latestPostsSettings(undefined), { order: "newest", ids: [], count: 3 });
  const s = latestPostsSettings([{ id: "hero" }, { id: "latest_posts", order: "chosen", chosen: ["x", "x", "y", 4], limit: 5 }]);
  assert.deepEqual(s, { order: "chosen", ids: ["x", "y"], count: 5 });
});

const summary = (slug: string, publishedAt: string): PostSummary => ({
  id: slug, title: slug, slug, summary: "", coverUrl: "", coverAlt: "", category: null, authorName: "", publishedAt, readingMinutes: 1,
});
const real = [summary("a", "2026-12-01T00:00:00Z"), summary("c", "2026-12-12T00:00:00Z"), summary("b", "2026-12-05T00:00:00Z"), summary("d", "2026-12-13T00:00:00Z")];

test("plans: only plans that include the blog get the section", () => {
  for (const plan of ["pro-site", "website-blog", "website-bookings-blog", "website-store-blog", "custom-site"]) {
    assert.equal(latestPostsAllowed(plan), true, plan);
  }
  for (const plan of ["starter-site", "basic-site", "growth-site", "premium-site", "launch"]) {
    assert.equal(latestPostsAllowed(plan), false, plan);
  }
});

test("live website: newest first, limited by the setting, hidden without a blog plan or without posts", () => {
  const live = { setting: "3", planName: "website-blog", isPreview: false };
  assert.deepEqual(latestPostsView({ ...live, posts: real }).posts.map((p) => p.slug), ["d", "c", "b"]);
  assert.equal(latestPostsView({ ...live, setting: "6", posts: real }).posts.length, 4);
  assert.equal(latestPostsView({ ...live, planName: "starter-site", posts: real }).show, false);
  const none = latestPostsView({ ...live, posts: [] });
  assert.equal(none.show, false);
  assert.equal(none.note, null);
});

test("editor preview: with sample posts and a note when there is nothing real to show", () => {
  const empty = latestPostsView({ posts: [], setting: "3", planName: undefined, isPreview: true });
  assert.equal(empty.show, true);
  assert.equal(empty.posts.length, 3);
  assert.ok(empty.posts.every((p) => p.id.startsWith("sample-")));
  assert.equal(empty.note, LATEST_POSTS_NOTE_EMPTY);

  const noPlan = latestPostsView({ posts: real, setting: "3", planName: "starter-site", isPreview: true });
  // A website plan without the blog (Entry, Growth) never draws it, not even in the editor preview.
  assert.equal(noPlan.show, false);
  assert.equal(noPlan.posts.length, 0);
  for (const plan of ["starter-site", "basic-site", "growth-site", "premium-site"]) {
    assert.equal(latestPostsView({ posts: real, setting: 3, planName: plan, isPreview: false }).show, false, plan);
    assert.equal(latestPostsView({ posts: real, setting: 3, planName: plan, isPreview: true }).show, false, plan);
    assert.equal(latestPostsView({ posts: real, setting: 3, order: "chosen", chosen: [real[0].id], planName: plan, isPreview: false }).show, false, plan);
  }

  const fine = latestPostsView({ posts: real, setting: "3", planName: "website-blog", isPreview: true });
  assert.equal(fine.note, null);
  assert.deepEqual(fine.posts.map((p) => p.slug), ["d", "c", "b"]);
});

test("sample posts talk about a website, in any business's words, with no claims", () => {
  const samples = sampleSummaries("website", "groundwork", NOW);
  assert.equal(samples.length, 3);
  const words = samples.map((p) => `${p.title} ${p.summary}`).join(" ").toLowerCase();
  assert.ok(!/portfolio|design|store|shop|customer|price|%/.test(words), words);
  assert.ok(samples[0].publishedAt > samples[2].publishedAt);
});

test("Groundwork lists 'Latest posts' as a Home part with the settings the owner needs", () => {
  const section = theme.editableSections.find((s: any) => s.id === "latest_posts") as any;
  assert.ok(section, "section exists");
  assert.equal(section.supportsToggle, true);
  assert.deepEqual(section.pages, ["home"]);
  assert.equal(section.type, "groundwork_latest_posts");
  assert.equal(isPortfolioSection(section.type), true);
  const keys = section.fields.map((f: any) => f.key);
  for (const k of ["eyebrow", "title", "intro", "order", "limit", "chosen", "buttonLabel"]) assert.ok(keys.includes(k), k);
  const limit = section.fields.find((f: any) => f.key === "limit");
  assert.deepEqual([limit.type, limit.min, limit.max, limit.defaultValue], ["number", 1, 12, 3]);
  const order = section.fields.find((f: any) => f.key === "order");
  assert.deepEqual(order.options.map((o: any) => o.value), ["newest", "chosen"]);
  const chosen = section.fields.find((f: any) => f.key === "chosen");
  assert.equal(chosen.type, "post_multi");
  const content = (defaultContent() as any).latest_posts;
  assert.equal(content.title, "Latest posts");
  assert.equal(content.buttonLabel, "View all posts");
  assert.equal(content.limit, 3);
  assert.equal(content.order, "newest");
  assert.deepEqual(content.chosen, []);
  assert.equal(content.enabled, true);
  assert.ok(DEFAULT_HOME_ORDER.includes("latest_posts" as any));
});

test("the link picker offers Blog on blog plans, matches a search, and saves a plain /blog link", () => {
  const target = blogLinkTarget("website-blog");
  assert.deepEqual([target?.label, target?.href, target?.fixed], ["Blog", "/blog", true]);
  assert.ok(blogLinkTarget("website-blog", "bl"));
  assert.equal(blogLinkTarget("website-blog", "contact"), null);
  assert.equal(blogLinkTarget("starter-site"), null);
});

test("a post with no real category shows no category label", async () => {
  const { realCategoryName } = await import("../lib/blog/format");
  assert.equal(realCategoryName(null), null);
  assert.equal(realCategoryName({ name: "Uncategorised" }), null);
  assert.equal(realCategoryName({ name: " uncategorized " }), null);
  assert.equal(realCategoryName({ name: "News" }), "News");
});
