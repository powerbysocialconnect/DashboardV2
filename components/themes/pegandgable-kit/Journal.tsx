"use client";

/** The journal: the list of posts and a single post. */
import React from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, editable, str } from "@/components/themes/shop-kit/shared";
import ShareRow from "@/components/blog/ShareRow";
import { fillText, realCategoryName } from "@/lib/blog/format";
import PostTiles, { shortDate } from "./PostTiles";

export function JournalView({ posts, categories, activeCategory, page, totalPages }: PageViewData["journal"]) {
  const { isPreview } = useStorefront();
  const link = useStoreLink();
  const ui = useUIStrings();
  const s = useKitSection("journal_page");
  const category = categories.find((c) => c.slug === activeCategory);
  const base = activeCategory ? `/blog/category/${activeCategory}` : "/blog";
  const pageHref = (n: number) => link(n <= 1 ? base : `${base}?page=${n}`);

  return (
    <section className="pg-page pg-journal kit-wrap">
      {str(s.eyebrow) ? (
        <p className="pg-meta-line" {...editable(isPreview, "eyebrow")}>
          {str(s.eyebrow)}
        </p>
      ) : null}
      <h1 className="pg-page-title pc-heading" {...(category ? {} : editable(isPreview, "title"))}>
        {category?.name || str(s.title) || ui.blog}
      </h1>
      {!category && str(s.intro) ? (
        <p className="pg-page-intro" {...editable(isPreview, "intro")}>
          {str(s.intro)}
        </p>
      ) : null}
      {categories.length > 0 ? (
        <nav className="pg-journal-cats" aria-label={ui.blog}>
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
      {str(s.listHeading) ? (
        <h2 className="pg-posts-title pc-heading pg-journal-list" {...editable(isPreview, "listHeading")}>
          {str(s.listHeading)}
        </h2>
      ) : null}
      {posts.length === 0 ? <p className="pg-page-intro">{ui.noPosts}</p> : <PostTiles posts={posts} />}
      {totalPages > 1 ? (
        <nav className="pg-journal-pages">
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

const on = (value: unknown): boolean => value === true || value === "true";

export function PostArticle({ post, more, url, preview }: PageViewData["post"]) {
  const { isPreview } = useStorefront();
  const link = useStoreLink();
  const ui = useUIStrings();
  const s = useKitSection("journal_page");
  const latest = useKitSection("latest_posts");
  const category = realCategoryName(post.category);

  return (
    <article className="pg-page pg-article kit-wrap">
      {preview ? (
        <p role="status" className="pg-article-notice">
          {ui.previewNotice}
        </p>
      ) : null}
      <p className="pg-meta-line pg-article-crumb">
        <Link href={link("/blog")}>{str(s.eyebrow) || ui.blog}</Link>
        {category && post.category ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={link(`/blog/category/${post.category.slug}`)}>{category}</Link>
          </>
        ) : null}
        <span aria-hidden="true">·</span>
        <time dateTime={post.publishedAt}>{shortDate(post.publishedAt)}</time>
      </p>
      <h1 className="pg-page-title pc-heading">{post.title}</h1>
      {post.summary ? <p className="pg-page-intro">{post.summary}</p> : null}
      {on(s.showByline) && post.authorName ? (
        <p className="pg-meta-line">
          {fillText(ui.byAuthor, { name: post.authorName })} · {fillText(ui.minRead, { minutes: post.readingMinutes })}
        </p>
      ) : null}
      {post.coverUrl ? (
        <span className="pg-article-cover">
          <img src={post.coverUrl} alt={post.coverAlt} />
        </span>
      ) : null}
      {/* Sanitised by the loader. */}
      <div className="pg-article-body pc-prose" dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />
      {post.tags.length > 0 ? (
        <ul className="pg-article-tags">
          {post.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      ) : null}
      {on(s.showShare) && !preview && !isPreview ? (
        <div className="pg-article-share">
          <ShareRow url={url} title={post.title} />
        </div>
      ) : null}
      {more.length > 0 && latest.enabled !== false ? (
        <section className="pg-article-more">
          <h2 className="pg-posts-title pc-heading">{str(latest.title) || ui.morePosts}</h2>
          <PostTiles posts={more} />
        </section>
      ) : null}
    </article>
  );
}
