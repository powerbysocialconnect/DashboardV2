import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { isBlogPhoto, BLOG_LIMITS, effectiveStatus, readingMinutes, validateCategoryName, validatePost } from "@/lib/blog/model";
import { createCategory, createPost, deletePost, listPosts, updatePost } from "@/lib/blog/postsService";
import { ensureSamplePosts, SAMPLE_POST_SLUGS, sampleSummaries, THEME_SAMPLE_PHOTOS, samplePhotosFor } from "@/lib/blog/samplePosts";
import { normalizePageSlug } from "@/lib/stores/ownerPages";
import { storePhotoPrefix } from "@/lib/portfolio/model";
import { flattenNav } from "@/lib/dashboard/navigation";

const URL_BASE = "https://test.supabase.co";
const STORE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const prefix = storePhotoPrefix(URL_BASE, STORE);
const NOW = new Date("2026-12-15T10:00:00Z");
const ctx = { photoPrefix: prefix, now: NOW, categoryIds: new Set<string>() };
const body = "<p>Hello there, this is the post.</p>";

function fakeDb(tables: Record<string, any[]>) {
  let nextId = 0;
  return {
    tables,
    from(table: string) {
      const rows = (tables[table] ||= []);
      const filters: Array<[string, unknown]> = [];
      let op: { kind: "select" | "insert" | "update" | "delete"; value?: any } = { kind: "select" };
      const run = () => {
        const match = (row: any) => filters.every(([k, v]) => row[k] === v);
        if (op.kind === "insert") {
          const row = { id: `id-${++nextId}`, created_at: "x", updated_at: "x", old_slugs: [], tags: [], ...op.value };
          rows.push(row);
          return [row];
        }
        const found = rows.filter(match);
        if (op.kind === "update") found.forEach((row) => Object.assign(row, op.value));
        if (op.kind === "delete") tables[table] = rows.filter((row) => !match(row));
        return found;
      };
      const q: any = {
        select: () => q,
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        order: () => q,
        insert: (value: any) => ((op = { kind: "insert", value }), q),
        update: (value: any) => ((op = { kind: "update", value }), q),
        delete: () => ((op = { kind: "delete" }), q),
        single: async () => ({ data: run()[0] ?? null, error: null }),
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve: any, reject: any) => Promise.resolve({ data: run(), error: null }).then(resolve, reject),
      };
      return q;
    },
  } as any;
}

test("a draft only needs a title", () => {
  const r = validatePost({ title: "Hello" }, ctx);
  assert.ok(r.ok);
  assert.equal(r.value.slug, "hello");
  assert.equal(r.value.status, "draft");
  assert.equal(r.value.published_at, null);
});

test("post validation is strict", () => {
  const bad: Array<[Record<string, unknown>, RegExp]> = [
    [{ title: " " }, /title/i],
    [{ title: "x".repeat(BLOG_LIMITS.title + 1) }, new RegExp(String(BLOG_LIMITS.title))],
    [{ slug: "category" }, /another web address/],
    [{ cover_url: "https://evil.example/x.jpg" }, /again/i],
    [{ cover_url: `${storePhotoPrefix(URL_BASE, OTHER)}a.jpg` }, /again/i],
    [{ category_id: "nope" }, /categories/],
    [{ status: "live" }, /draft, scheduled or published/],
    [{ status: "published", body_html: "<p> </p>" }, /Write the post text/],
    [{ status: "scheduled", body_html: body }, /date and time/],
    [{ status: "scheduled", body_html: body, scheduled_at: "2026-12-14T10:00:00Z" }, /future/],
    [{ tags: "a" }, /list/],
  ];
  for (const [patch, expected] of bad) {
    const r = validatePost({ title: "Post", ...patch }, ctx);
    assert.equal(r.ok, false, JSON.stringify(patch));
    if (!r.ok) assert.match(r.error, expected);
  }
});

test("publishing sets the date, scheduling keeps the chosen time, scripts are stripped", () => {
  const now = validatePost({ title: "A", status: "published", body_html: `${body}<script>x()</script>` }, ctx);
  assert.ok(now.ok);
  assert.equal(now.value.published_at, NOW.toISOString());
  assert.doesNotMatch(now.value.body_html, /script/);

  const later = validatePost({ title: "A", status: "scheduled", body_html: body, scheduled_at: "2026-12-20T09:00:00Z" }, ctx);
  assert.ok(later.ok);
  assert.equal(later.value.published_at, "2026-12-20T09:00:00.000Z");

  const kept = validatePost(
    { title: "A", status: "published", body_html: body },
    { ...ctx, current: { status: "published", published_at: "2026-11-01T00:00:00.000Z" } }
  );
  assert.ok(kept.ok);
  assert.equal(kept.value.published_at, "2026-11-01T00:00:00.000Z");
});

test("a due scheduled post counts as published", () => {
  assert.equal(effectiveStatus({ status: "scheduled", published_at: "2026-12-14T00:00:00Z" }, NOW), "published");
  assert.equal(effectiveStatus({ status: "scheduled", published_at: "2026-12-16T00:00:00Z" }, NOW), "scheduled");
  assert.equal(effectiveStatus({ status: "draft", published_at: null }, NOW), "draft");
});

test("category names and reading time", () => {
  assert.ok(validateCategoryName({ name: "News" }).ok);
  assert.equal(validateCategoryName({ name: "  " }).ok, false);
  assert.equal(readingMinutes("<p>short</p>"), 1);
  assert.equal(readingMinutes(`<p>${"word ".repeat(450)}</p>`), 3);
});

test("the service numbers automatic slugs, refuses typed clashes and stays inside the store", async () => {
  const db = fakeDb({});
  const first = await createPost(db, STORE, { title: "Hello" }, { supabaseUrl: URL_BASE, defaultAuthor: "Studio" });
  const second = await createPost(db, STORE, { title: "Hello" }, { supabaseUrl: URL_BASE });
  assert.ok(first.ok && second.ok);
  assert.equal(first.value.slug, "hello");
  assert.equal(first.value.author_name, "Studio");
  assert.equal(second.value.slug, "hello-2");
  const clash = await createPost(db, STORE, { title: "Other", slug: "hello" }, { supabaseUrl: URL_BASE });
  assert.deepEqual([clash.ok, !clash.ok && clash.status], [false, 409]);

  const elsewhere = await createPost(db, OTHER, { title: "Hello" }, { supabaseUrl: URL_BASE });
  assert.ok(elsewhere.ok);
  assert.equal(elsewhere.value.slug, "hello");

  const list = await listPosts(db, STORE);
  assert.ok(list.ok);
  assert.equal(list.value.length, 2);

  // Another store's post is invisible and untouchable from this store.
  const stolen = await updatePost(db, STORE, elsewhere.value.id, { title: "Mine now" }, { supabaseUrl: URL_BASE });
  assert.equal(stolen.ok, false);
  const removed = await deletePost(db, STORE, elsewhere.value.id);
  assert.equal(removed.ok, false);
  assert.equal(db.tables.blog_posts.length, 3);
});

test("a live post keeps its old address for redirects", async () => {
  const db = fakeDb({});
  const made = await createPost(db, STORE, { title: "Launch", status: "published", body_html: body }, { supabaseUrl: URL_BASE, now: NOW });
  assert.ok(made.ok);
  const moved = await updatePost(db, STORE, made.value.id, { slug: "launch-day" }, { supabaseUrl: URL_BASE, now: NOW });
  assert.ok(moved.ok);
  assert.equal(moved.value.slug, "launch-day");
  assert.deepEqual(moved.value.old_slugs, ["launch"]);
  assert.equal(moved.value.published_at, NOW.toISOString());
});

test("a category can be added", async () => {
  const db = fakeDb({});
  const made = await createCategory(db, STORE, { name: "News" });
  assert.ok(made.ok);
  assert.equal(made.value.slug, "news");
});

test("the migration is additive, turns row security on and keeps owners apart", () => {
  const sql = readFileSync("sql/migrations/20261223_blog.sql", "utf8").replace(/^--.*$/gm, "");
  assert.doesNotMatch(sql, /drop\s+table|truncate|alter\s+table\s+(?!public\.blog_|blog_)/i);
  for (const table of ["blog_posts", "blog_categories"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.match(sql, /owner_id = auth\.uid\(\)/);
  assert.match(sql, /public\.is_admin\(\)/);
  assert.match(sql, /status in \('published', ?'scheduled'\)/i);
  assert.match(sql, /published_at <= now\(\)/i);
  assert.match(sql, /is_store_publicly_accessible/);
});

test("Blog is in the owner menu for shops and websites", () => {
  for (const site of [false, true]) {
    assert.ok(flattenNav(site).some((l) => l.href === "/dashboard/blog"));
  }
});

// ---- sample posts -------------------------------------------------------------------------------

function fakeAdmin(state: { posts: any[]; cats: any[] }) {
  const q = (table: string) => {
    const rows = () => (table === "blog_posts" ? state.posts : state.cats);
    const api: any = {
      select: (_c?: string, o?: any) => (o?.head ? { eq: async () => ({ count: rows().length, error: null }) } : api),
      eq: () => api,
      upsert: (list: any[]) => ({
        select: async () => {
          const target = rows();
          const added = list.filter((r) => !target.some((x) => x.slug === r.slug)).map((r, i) => ({ ...r, id: `${table}-${target.length + i}` }));
          target.push(...added);
          return { data: added, error: null };
        },
      }),
    };
    return api;
  };
  return { from: q } as any;
}

test("sample posts: 3 published posts per kind, no claims, bundled pictures, valid as real posts", async () => {
  for (const kind of ["website", "store"] as const) {
    const state = { posts: [] as any[], cats: [] as any[] };
    const r = await ensureSamplePosts(fakeAdmin(state), "s1", { kind, authorName: "Marlow Studio", now: new Date("2026-12-15T10:00:00Z") });
    assert.equal(r.created, 3);
    assert.equal(state.posts.length, 3);
    assert.equal(state.cats.length, 2);
    for (const p of state.posts) {
      assert.equal(p.status, "published");
      assert.match(p.cover_url, /^\/themes\/[a-z-]+\/[\w.-]+$/);
      assert.ok(p.category_id);
      const text = `${p.title} ${p.summary} ${p.body_html}`.toLowerCase();
      assert.doesNotMatch(text, /\b(sale|discount|free shipping|delivery|best[- ]selling|%|£|\$|€)/);
      if (kind === "website") assert.doesNotMatch(text, /store|shop|customer|shopper/);
      const ok = validatePost(
        { title: p.title, slug: p.slug, summary: p.summary, body_html: p.body_html, cover_url: p.cover_url, cover_alt: p.cover_alt, status: "draft" },
        { photoPrefix: "https://x.supabase.co/storage/v1/object/public/products/stores/s1/", now: new Date(), categoryIds: new Set() }
      );
      assert.ok(ok.ok, JSON.stringify(ok));
    }
    assert.deepEqual(new Set(state.posts.map((p) => p.slug)), new Set(SAMPLE_POST_SLUGS(kind)));
  }
});

test("sample posts: never added to a site that already has posts, and never twice", async () => {
  const state = { posts: [{ slug: "mine" }] as any[], cats: [] as any[] };
  assert.equal((await ensureSamplePosts(fakeAdmin(state), "s1", { kind: "store" })).skipped, "has-posts");
  assert.equal(state.posts.length, 1);
  const fresh = { posts: [] as any[], cats: [] as any[] };
  await ensureSamplePosts(fakeAdmin(fresh), "s1", { kind: "website" });
  await ensureSamplePosts(fakeAdmin(fresh), "s1", { kind: "website" });
  assert.equal(fresh.posts.length, 3);
});

test("sample posts: the automatic run leaves a site alone once it has blog categories", async () => {
  const state = { posts: [] as any[], cats: [{ slug: "news" }] as any[] };
  const r = await ensureSamplePosts(fakeAdmin(state), "s1", { kind: "website", skipIfCategories: true });
  assert.equal(r.created, 0);
  assert.equal(state.posts.length, 0);
});

test("review fixes: 'blog' is not an owner page address, and 10 longest tags fit the database limit", () => {
  assert.equal(normalizePageSlug("blog").ok, false);
  const tags = Array.from({ length: BLOG_LIMITS.tags }, (_, i) => String(i).repeat(BLOG_LIMITS.tag).slice(0, BLOG_LIMITS.tag));
  assert.ok(tags.join(",").length <= 400);
  const long = validatePost(
    { title: "T", slug: "t", status: "draft", tags: [...tags, "x".repeat(BLOG_LIMITS.tag + 1)] },
    { photoPrefix: "https://x.supabase.co/p/", now: new Date(), categoryIds: new Set() }
  );
  assert.equal(long.ok, false);
});

test("sample photos: every theme's three photos exist, differ, and are accepted as post covers", () => {
  const prefix = "https://x.supabase.co/storage/v1/object/public/products/stores/s1/";
  for (const code of [...Object.keys(THEME_SAMPLE_PHOTOS), "core", undefined]) {
    const urls = samplePhotosFor(code as string | undefined);
    assert.equal(new Set(urls).size, 3);
    for (const url of urls) {
      assert.ok(existsSync(`public${url}`), `missing ${url}`);
      assert.ok(isBlogPhoto(url, prefix), url);
    }
  }
  assert.equal(isBlogPhoto("/themes/../secret.jpg", prefix), false);
  assert.equal(isBlogPhoto("/themes/groundwork/x.svg", prefix), false);
  assert.equal(isBlogPhoto("https://evil.example/a.jpg", prefix), false);
});

test("sample posts: painter theme uses its sample-pack blogPosts for both summaries and seeded posts", async () => {
  const state = { posts: [] as any[], cats: [] as any[] };
  const r = await ensureSamplePosts(fakeAdmin(state), "s1", {
    kind: "website",
    themeCode: "painter",
    now: new Date("2026-12-15T10:00:00Z"),
  });
  assert.equal(r.created, 3);
  assert.deepEqual(
    state.posts.map((p) => p.title),
    ["Choosing a finish by room", "Preparing for your decorator", "Keeping painted doors looking good"]
  );
  assert.deepEqual(
    state.cats.map((c) => c.name),
    ["Guide", "Planning", "Care"]
  );
  const summaries = sampleSummaries("website", "painter", new Date("2026-12-15T10:00:00Z"));
  assert.deepEqual(
    summaries.map((s) => s.title),
    state.posts.map((p) => p.title)
  );
  assert.deepEqual(
    summaries.map((s) => s.category?.name),
    ["Guide", "Planning", "Care"]
  );
  for (const p of state.posts) {
    assert.match(p.cover_url, /^\/themes\/painter\/.+\.webp$/);
    const text = `${p.title} ${p.summary} ${p.body_html}`.toLowerCase();
    assert.doesNotMatch(text, /[0-9£$€%]/);
  }
});
