import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  builtInLinkLabel,
  flattenStructuredLinks,
  isSafeCustomLinkInput,
  isSafeLinkUrl,
  MAX_LINK_URL_LENGTH,
  mergeBuiltInAndCustomPages,
  normalizeLinkValue,
  type StructuredLinkValue,
} from "../../lib/themes/linkValue";
import {
  collectStructuredLinkRefs,
  resolveThemeConfigLinks,
} from "../../lib/themes/resolveLinks";
import { validateThemeConfig } from "../../lib/themes/validateThemeConfig";
import type { ThemeDefinition } from "../../lib/themes/types";

describe("linkValue helpers", () => {
  it("validates safe links, preserves saved http:// links, and rejects http:// on new custom input", () => {
    assert.equal(isSafeLinkUrl(""), true);
    assert.equal(isSafeLinkUrl("/"), true);
    assert.equal(isSafeLinkUrl("/pages/about"), true);
    assert.equal(isSafeLinkUrl("#contact"), true);
    assert.equal(isSafeLinkUrl("https://example.com/shop"), true);
    assert.equal(isSafeLinkUrl("http://example.com"), true);
    assert.equal(isSafeLinkUrl("mailto:hi@example.com"), true);
    assert.equal(isSafeLinkUrl("tel:+44123456789"), true);

    assert.equal(isSafeCustomLinkInput("https://example.com/shop"), true);
    assert.equal(isSafeCustomLinkInput("/pages/about"), true);
    assert.equal(isSafeCustomLinkInput("http://example.com"), false);

    assert.equal(isSafeLinkUrl("//evil.com"), false);
    assert.equal(isSafeLinkUrl("/\\evil.com"), false);
    assert.equal(isSafeLinkUrl("javascript:alert(1)"), false);
    assert.equal(isSafeLinkUrl("data:text/html,hi"), false);
    assert.equal(isSafeLinkUrl(`https://example.com/${"a".repeat(MAX_LINK_URL_LENGTH)}`), false);
  });

  it("normalizes legacy plain strings and built-in routes cleanly", () => {
    assert.equal(builtInLinkLabel("/"), "Home");
    assert.equal(builtInLinkLabel("/collections/all"), "Shop all");
    assert.equal(builtInLinkLabel("/blog"), "Blog");
    assert.equal(builtInLinkLabel("/contact"), "Contact");

    const legacyCustom = normalizeLinkValue("https://partner.example.com/offer");
    assert.equal(legacyCustom.type, "custom");
    assert.equal(legacyCustom.id, null);
    assert.equal(legacyCustom.url, "https://partner.example.com/offer");

    const builtIn = normalizeLinkValue("/contact");
    assert.equal(builtIn.type, "page");
    assert.equal(builtIn.label, "Contact");
    assert.equal(builtIn.url, "/contact");
  });

  it("flattens nested StructuredLinkValue objects for preview without mutating input", () => {
    const input = {
      hero: {
        ctaLink: { type: "page", id: "p-1", url: "/pages/about", label: "About" } as StructuredLinkValue,
        links: [
          { label: "Shop", url: { type: "category", id: "c-1", url: "/collections/coats", label: "Coats" } },
        ],
      },
    };
    const flat = flattenStructuredLinks(input);
    assert.equal(flat.hero.ctaLink, "/pages/about");
    assert.equal(flat.hero.links[0].url, "/collections/coats");
    assert.equal(typeof input.hero.ctaLink, "object");
  });
});

describe("validateThemeConfig for url fields", () => {
  const theme: ThemeDefinition = {
    code: "test-links",
    name: "Test Links",
    version: 1,
    editableSections: [
      {
        id: "hero",
        type: "hero",
        label: "Hero",
        fields: [
          { key: "ctaLink", label: "Button Link", type: "url" },
          {
            key: "links",
            label: "Links",
            type: "repeater",
            itemFields: [
              { key: "label", label: "Label", type: "text" },
              { key: "url", label: "URL", type: "url" },
            ],
          },
        ],
      },
    ],
  };

  it("accepts both legacy strings and StructuredLinkValue objects", () => {
    const res = validateThemeConfig(theme, {
      tokens: {},
      sections: {
        hero: {
          ctaLink: { type: "page", id: "page-1", url: "/pages/about", label: "About" },
          links: [
            { label: "Legacy", url: "/collections/all" },
            { label: "Post", url: { type: "post", id: "post-1", url: "/blog/launch", label: "Launch" } },
          ],
        },
      },
    });
    assert.equal(res.valid, true);
    assert.deepEqual(res.sanitized.sections.hero.ctaLink, {
      type: "page",
      id: "page-1",
      url: "/pages/about",
      label: "About",
    });
    assert.equal((res.sanitized.sections.hero.links as Array<{ url: unknown }>)[0].url, "/collections/all");
  });

  it("rejects unsafe urls inside StructuredLinkValue", () => {
    const res = validateThemeConfig(theme, {
      tokens: {},
      sections: {
        hero: {
          ctaLink: { type: "custom", id: null, url: "javascript:alert(1)" },
        },
      },
    });
    assert.equal(res.valid, false);
  });
});

describe("resolveThemeConfigLinks", () => {
  it("resolves renamed slugs/handles to current URLs and drops deleted/hidden/unpublished targets", async () => {
    const sections = {
      hero: {
        ctaLink: { type: "page", id: "page-live", url: "/pages/old-slug", label: "About" },
        secondaryLink: { type: "page", id: "page-draft", url: "/pages/draft", label: "Draft" },
      },
      tiles: {
        items: [
          { url: { type: "category", id: "cat-live", url: "/collections/old-cat", label: "Coats" } },
          { url: { type: "category", id: "cat-hidden", url: "/collections/hidden", label: "Hidden" } },
          { url: { type: "product", id: "prod-live", url: "/product/old-handle", label: "Coat" } },
          { url: { type: "product", id: "prod-draft", url: "/product/draft", label: "Draft Coat" } },
          { url: { type: "post", id: "post-live", url: "/blog/old-post", label: "News" } },
          { url: { type: "post", id: "post-future", url: "/blog/future", label: "Future" } },
          { url: { type: "page", id: null, url: "/contact", label: "Contact" } },
          { url: { type: "custom", id: null, url: "https://example.com" } },
          { url: "/collections/all" },
        ],
      },
    };

    const refs = collectStructuredLinkRefs(sections);
    assert.equal(refs.page.size, 2);
    assert.equal(refs.category.size, 2);
    assert.equal(refs.product.size, 2);
    assert.equal(refs.post.size, 2);

    const mockAdmin = {
      from(table: string) {
        return {
          select() {
            return {
              eq() {
                return {
                  in: async () => {
                    if (table === "store_pages") {
                      return {
                        data: [
                          { id: "page-live", slug: "new-about", is_published: true },
                          { id: "page-draft", slug: "draft", is_published: false },
                        ],
                      };
                    }
                    if (table === "categories") {
                      return {
                        data: [
                          { id: "cat-live", slug: "winter-coats", active: true },
                          { id: "cat-hidden", slug: "hidden", active: false },
                        ],
                      };
                    }
                    if (table === "products") {
                      return {
                        data: [
                          { id: "prod-live", handle: "wool-coat-v2", active: true, status: "active", visibility: "visible" },
                          { id: "prod-draft", handle: "draft", active: false, status: "draft", visibility: "visible" },
                        ],
                      };
                    }
                    if (table === "blog_posts") {
                      return {
                        data: [
                          { id: "post-live", slug: "spring-news", status: "published", published_at: "2026-01-01T00:00:00Z" },
                          { id: "post-future", slug: "future", status: "scheduled", published_at: "2099-01-01T00:00:00Z" },
                        ],
                      };
                    }
                    return { data: [] };
                  },
                };
              },
            };
          },
        };
      },
    } as never;

    // On a Pro plan (has blog):
    const resolved = await resolveThemeConfigLinks(mockAdmin, "store-1", "Pro", sections);
    assert.equal(resolved.hero.ctaLink, "/new-about");
    assert.equal(resolved.hero.secondaryLink, "");
    const urls = resolved.tiles.items.map((i) => i.url);
    assert.deepEqual(urls, [
      "/collections/winter-coats",
      "",
      "/product/wool-coat-v2",
      "",
      "/blog/spring-news",
      "",
      "/contact",
      "https://example.com",
      "/collections/all",
    ]);

    // On a Starter plan (no blog): blog post link resolves to ""
    const starterResolved = await resolveThemeConfigLinks(mockAdmin, "store-1", "Starter", sections);
    assert.equal(starterResolved.tiles.items[4].url, "");
  });

  it("resolves stall category links to /shop?cat= and deleted/inactive targets to /shop while leaving shops on /collections/", async () => {
    const sections = {
      announcement_bar: {
        link: { type: "category", id: "cat-live", url: "/shop?cat=cat-live", label: "Dresses" },
      },
      tiles: {
        items: [
          { url: { type: "category", id: "cat-hidden", url: "/shop?cat=cat-hidden", label: "Hidden" } },
          { url: { type: "category", id: "cat-deleted", url: "/shop?cat=cat-deleted", label: "Deleted" } },
          { url: { type: "product", id: "prod-live", url: "/product/old-handle", label: "Dress" } },
          { url: { type: "product", id: "prod-deleted", url: "/product/gone", label: "Gone" } },
        ],
      },
    };

    const mockAdmin = {
      from(table: string) {
        return {
          select() {
            return {
              eq() {
                return {
                  in: async () => {
                    if (table === "categories") {
                      return {
                        data: [
                          { id: "cat-live", slug: "dresses", active: true },
                          { id: "cat-hidden", slug: "hidden", active: false },
                        ],
                      };
                    }
                    if (table === "products") {
                      return {
                        data: [
                          { id: "prod-live", handle: "silk-dress", active: true, status: "active", visibility: "visible" },
                        ],
                      };
                    }
                    return { data: [] };
                  },
                };
              },
            };
          },
        };
      },
    } as never;

    const stallResolved = await resolveThemeConfigLinks(mockAdmin, "store-1", "Stall Basic", sections, {
      isStall: true,
    });
    assert.equal(stallResolved.announcement_bar.link, "/shop?cat=cat-live");
    assert.deepEqual(
      stallResolved.tiles.items.map((i) => i.url),
      ["/shop", "/shop", "/product/silk-dress", "/shop"]
    );

    const shopResolved = await resolveThemeConfigLinks(mockAdmin, "store-1", "Pro", sections);
    assert.equal(shopResolved.announcement_bar.link, "/collections/dresses");
    assert.deepEqual(
      shopResolved.tiles.items.map((i) => i.url),
      ["", "", "/product/silk-dress", ""]
    );
  });
});

describe("mergeBuiltInAndCustomPages", () => {
  it("emits /<slug> for owner pages, deduplicates shadowed built-in routes, and tags colliding titles with Your page", () => {
    assert.equal(builtInLinkLabel("/work"), "Work");
    assert.equal(builtInLinkLabel("/services"), "Services");
    assert.equal(builtInLinkLabel("/about"), "About");
    assert.equal(builtInLinkLabel("/projects"), "Projects");

    const builtIns = [
      { type: "page" as const, id: "builtin:home", label: "Home", href: "/", subtitle: "/", fixed: true },
      { type: "page" as const, id: "builtin:blog", label: "Blog", href: "/blog", subtitle: "/blog", fixed: true },
    ];
    const custom = [
      { id: "p-contact", title: "Contact", slug: "contact" },
      { id: "p-work", title: "Work", slug: "work" },
      { id: "p-services", title: "Services", slug: "services" },
      { id: "p-blog", title: "Blog", slug: "blog" },
      { id: "p-blog-alt", title: "Blog", slug: "journal" },
      { id: "p-about", title: "Our story", slug: "our-story" },
    ];

    const merged = mergeBuiltInAndCustomPages(builtIns, custom, { hasBlog: true });
    assert.deepEqual(
      merged.map((p) => ({ label: p.label, href: p.href, hint: p.hint })),
      [
        { label: "Home", href: "/", hint: undefined },
        { label: "Blog", href: "/blog", hint: undefined },
        { label: "Contact", href: "/contact", hint: undefined },
        { label: "Work", href: "/work", hint: undefined },
        { label: "Services", href: "/services", hint: undefined },
        { label: "Blog", href: "/journal", hint: "Your page" },
        { label: "Our story", href: "/our-story", hint: undefined },
      ]
    );

    // Without published contact or work pages, no phantom Contact or Work rows are added
    const withoutContactOrWork = mergeBuiltInAndCustomPages(builtIns, [{ id: "p-about", title: "About", slug: "about" }], {
      hasBlog: true,
    });
    assert.equal(withoutContactOrWork.some((p) => p.href === "/contact"), false);
    assert.equal(withoutContactOrWork.some((p) => p.href === "/work"), false);

    // Without an open built-in blog, an owner's own /blog page is kept without a hint
    const noBlog = mergeBuiltInAndCustomPages(
      builtIns.filter((b) => b.href !== "/blog"),
      [{ id: "p-blog", title: "Blog", slug: "blog" }],
      { hasBlog: false }
    );
    assert.equal(noBlog.some((p) => p.href === "/blog" && !p.hint), true);
  });
});
