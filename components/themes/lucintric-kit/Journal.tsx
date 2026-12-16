"use client";

/** The blog: the list of posts and a single post. */
import React from "react";
import Link from "next/link";
import ShareRow from "@/components/blog/ShareRow";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { fillText, realCategoryName } from "@/lib/blog/format";
import Crumbs from "./Crumbs";
import PostTiles, { postDate } from "./PostTiles";

const on = (value: unknown): boolean => value === true || value === "true";

export function JournalView({ posts, categories, activeCategory, page, totalPages }: PageViewData["journal"]) {
  const { isPreview } = useStorefront();
  const link = useStoreLink();
  const ui = useUIStrings();
  const s = useKitSection("journal_page");
  const category = categories.find((c) => c.slug === activeCategory);
  const base = activeCategory ? `/blog/category/${activeCategory}` : "/blog";
  const pageHref = (n: number) => link(n <= 1 ? base : `${base}?page=${n}`);
  const title = str(s.title) || ui.blog;

  return (
    <section className="lc-journal lc-wrap">
      <Crumbs trail={[{ label: str(s.homeLabel, "Home"), href: link("/") }, { label: title }]} />
      <header className="lc-journal-head">
        <h1 {...(category ? {} : editable(isPreview, "title"))}>{category?.name || title}</h1>
        {!category && str(s.intro) ? <p {...editable(isPreview, "intro")}>{str(s.intro)}</p> : null}
      </header>
      {categories.length > 0 ? (
        <nav className="lc-journal-cats" aria-label={ui.blog}>
          <Link href={link("/blog")} aria-current={activeCategory ? undefined : "page"}>
            {ui.allPosts}
          </Link>
          {categories.map((c) => (
            <Link key={c.id} href={link(`/blog/category/${c.slug}`)} aria-current={c.slug === activeCategory ? "page" : undefined}>
              {c.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {posts.length === 0 ? <p className="lc-journal-empty">{ui.noPosts}</p> : <PostTiles posts={posts} />}
      {totalPages > 1 ? (
        <nav className="lc-journal-pages">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} rel="prev">
              {ui.newerPosts}
            </Link>
          ) : (
            <span />
          )}
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} rel="next">
              {ui.olderPosts}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

export function PostArticle({ post, more, url, preview }: PageViewData["post"]) {
  const { isPreview } = useStorefront();
  const link = useStoreLink();
  const ui = useUIStrings();
  const s = useKitSection("journal_page");
  const latest = useKitSection("latest_posts");
  const category = realCategoryName(post.category);

  return (
    <article className="lc-article lc-wrap">
      <Crumbs
        trail={[
          { label: str(s.homeLabel, "Home"), href: link("/") },
          { label: str(s.title) || ui.blog, href: link("/blog") },
          { label: post.title },
        ]}
      />
      {preview ? (
        <p role="status" className="lc-posts-note">
          {ui.previewNotice}
        </p>
      ) : null}
      <header className="lc-journal-head">
        <p className="lc-post-meta">
          {category && post.category ? (
            <>
              <Link href={link(`/blog/category/${post.category.slug}`)}>{category}</Link>
              <span aria-hidden="true"> · </span>
            </>
          ) : null}
          <time dateTime={post.publishedAt}>{postDate(post.publishedAt)}</time>
        </p>
        <h1>{post.title}</h1>
        {post.summary ? <p>{post.summary}</p> : null}
        {on(s.showByline) && post.authorName ? (
          <p className="lc-post-meta">
            {fillText(ui.byAuthor, { name: post.authorName })} · {fillText(ui.minRead, { minutes: post.readingMinutes })}
          </p>
        ) : null}
      </header>
      {post.coverUrl ? <img className="lc-article-cover" src={post.coverUrl} alt={post.coverAlt} /> : null}
      {/* Sanitised by the loader. */}
      <div className="lc-article-body pc-prose" dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />
      {post.tags.length > 0 ? (
        <ul className="lc-article-tags">
          {post.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      ) : null}
      {on(s.showShare) && !preview && !isPreview ? (
        <div className="lc-article-share">
          <ShareRow url={url} title={post.title} />
        </div>
      ) : null}
      {more.length > 0 && latest.enabled !== false ? (
        <section className="lc-article-more">
          <h2 className="lc-h2">{str(latest.title) || ui.morePosts}</h2>
          <PostTiles posts={more} />
        </section>
      ) : null}
    </article>
  );
}
