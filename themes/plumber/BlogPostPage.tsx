"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Phone, Wrench } from "lucide-react";
import type { PostViewProps } from "@/components/blog/PostView";
import ShareRow from "@/components/blog/ShareRow";
import { useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { fillText, formatPostDate } from "@/lib/blog/format";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { ReviewsQuoteSection } from "./HomePage";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

export default function PlumberBlogPostPage({ live }: { live?: PostViewProps }) {
  const { content, hasPage, isPreview, link } = usePlumber();
  const ui = useUIStrings();
  const post = content.blog_post_page ?? {};
  const sd = content.service_detail ?? {};

  if (!live && !hasPage("blog") && !isPreview) return null;

  const callPhone = String(post.callPhone ?? "").trim();
  const callDigits = callPhone.replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";
  const callLabel = String(post.callLabel || (callPhone ? `Call ${callPhone}` : "")).trim();
  const callBtn = buttonColourProps(post, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });

  if (live) {
    const livePost = live.post;
    const eyebrowBase = String(post.eyebrow || ui.blog).trim();
    const metaLine = [
      livePost.category?.name,
      formatPostDate(livePost.publishedAt),
      fillText(ui.minRead, { minutes: livePost.readingMinutes }),
      livePost.authorName ? fillText(ui.byAuthor, { name: livePost.authorName }) : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <>
        <Mark id="blog_post_page">
          <section className="bp-hero-wrap bp-sp-hero">
            <div className="bp-wrap bp-sp-hero-grid">
              <div className="bp-sp-hero-copy">
                <p className="bp-mono bp-sp-eyebrow">
                  {livePost.category ? `${eyebrowBase} / ${livePost.category.name.toUpperCase()}` : eyebrowBase}
                </p>
                <h1 className="bp-display bp-sp-title">{livePost.title}</h1>
                {livePost.summary ? <p className="bp-sp-intro">{livePost.summary}</p> : null}
              </div>

              <div className="bp-sp-hero-visual is-badge">
                <span className="bp-sp-hero-circle" aria-hidden="true">
                  <Wrench size={46} />
                </span>
              </div>
            </div>
          </section>

          <article id="article-body" className="bp-section bp-bp-article-section">
            <div className="bp-bp-article">
              {live.preview ? (
                <p role="status" className="bp-bp-tip" style={{ marginBottom: 24 }}>
                  {ui.previewNotice}
                </p>
              ) : null}
              {metaLine ? <p className="bp-bp-meta">{metaLine}</p> : null}
              {livePost.coverUrl ? (
                <div className="bp-bp-cover">
                  <img
                    src={livePost.coverUrl}
                    alt={livePost.coverAlt || livePost.title}
                    className="bp-bp-cover-img"
                  />
                </div>
              ) : null}

              <div
                className="bp-bp-p pc-prose"
                // Sanitised by the platform loader.
                dangerouslySetInnerHTML={{ __html: livePost.bodyHtml }}
              />

              {livePost.tags.length > 0 ? (
                <div className="bp-wp-filters" style={{ marginTop: 24 }}>
                  {livePost.tags.map((tag) => (
                    <span key={tag} className="bp-wp-filter">
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {!live.preview ? (
                <div style={{ marginTop: 24 }}>
                  <ShareRow url={live.url} title={livePost.title} />
                </div>
              ) : null}

              {(callLabel && callHref) || link("/contact") ? (
                <div className="bp-bp-cta-box">
                  {post.ctaHeading ? <h2 className="bp-display bp-bp-cta-title">{String(post.ctaHeading)}</h2> : null}
                  {callLabel && callHref ? (
                    <a
                      href={callHref}
                      className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                      style={callBtn.style}
                    >
                      <span>{callLabel}</span>
                      <Phone size={16} aria-hidden />
                    </a>
                  ) : (
                    <Link
                      href={link("/contact")}
                      className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                      style={callBtn.style}
                    >
                      <span>Get a quote</span>
                      <ArrowRight size={16} aria-hidden />
                    </Link>
                  )}
                </div>
              ) : null}
            </div>
          </article>
        </Mark>

        {live.more.length > 0 ? (
          <section className="bp-section bp-sd-cards-section">
            <div className="bp-wrap">
              {post.moreHeading ? <h2 className="bp-display bp-sd-sec-title">{String(post.moreHeading)}</h2> : null}
              <div className="bp-sd-photo-row">
                {live.more.map((m) => (
                  <Link key={m.id} href={link(`/blog/${m.slug}`)} className="bp-sd-photo-card">
                    {m.coverUrl ? (
                      <div className="bp-sd-photo-media">
                        <img
                          src={m.coverUrl}
                          alt={m.coverAlt || m.title}
                          className="bp-sd-photo-img"
                        />
                      </div>
                    ) : null}
                    <h3 className="bp-display bp-sd-photo-title">{m.title}</h3>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <ReviewsQuoteSection />
      </>
    );
  }

  const adviceItems = (Array.isArray(sd.adviceItems) ? sd.adviceItems : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );

  return (
    <>
      <Mark id="blog_post_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {post.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(post.eyebrow)}</p> : null}
              {post.heading ? <h1 className="bp-display bp-sp-title">{String(post.heading)}</h1> : null}
              {post.intro ? <p className="bp-sp-intro">{String(post.intro)}</p> : null}
              {post.buttonLabel ? (
                <div className="bp-sp-hero-actions">
                  <a href="#article-body" className="bp-pill bp-pill--dark">
                    <span>{String(post.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </a>
                </div>
              ) : null}
            </div>

            <div className="bp-sp-hero-visual is-badge">
              <span className="bp-sp-hero-circle" aria-hidden="true">
                <Wrench size={46} />
              </span>
            </div>
          </div>
        </section>

        <article id="article-body" className="bp-section bp-bp-article-section">
          <div className="bp-bp-article">
            {post.meta ? <p className="bp-bp-meta">{String(post.meta)}</p> : null}
            {post.coverPhoto ? (
              <div className="bp-bp-cover">
                <img
                  src={String(post.coverPhoto)}
                  alt={String(post.coverPhotoAlt || post.heading || "")}
                  className="bp-bp-cover-img"
                />
              </div>
            ) : null}

            {post.sec1Heading ? <h2 className="bp-display bp-bp-h2">{String(post.sec1Heading)}</h2> : null}
            {post.sec1Body ? <p className="bp-bp-p">{String(post.sec1Body)}</p> : null}
            {post.sec1Body2 ? <p className="bp-bp-p">{String(post.sec1Body2)}</p> : null}

            {post.pullQuote ? (
              <blockquote className="bp-bp-quote">
                <p>{String(post.pullQuote)}</p>
              </blockquote>
            ) : null}

            {post.sec2Heading ? <h2 className="bp-display bp-bp-h2">{String(post.sec2Heading)}</h2> : null}
            {post.sec2Body ? <p className="bp-bp-p">{String(post.sec2Body)}</p> : null}
            {post.sec2Body2 ? <p className="bp-bp-p">{String(post.sec2Body2)}</p> : null}

            {post.tipBody ? (
              <div className="bp-bp-tip">
                {post.tipLabel ? <p className="bp-bp-tip-label">{String(post.tipLabel)}</p> : null}
                <p className="bp-bp-tip-body">{String(post.tipBody)}</p>
              </div>
            ) : null}

            {post.sec3Heading ? <h2 className="bp-display bp-bp-h2">{String(post.sec3Heading)}</h2> : null}
            {post.sec3Body ? <p className="bp-bp-p">{String(post.sec3Body)}</p> : null}
            {post.sec3Body2 ? <p className="bp-bp-p">{String(post.sec3Body2)}</p> : null}

            {post.ctaHeading || (callLabel && callHref) ? (
              <div className="bp-bp-cta-box">
                {post.ctaHeading ? <h2 className="bp-display bp-bp-cta-title">{String(post.ctaHeading)}</h2> : null}
                {callLabel && callHref ? (
                  <a
                    href={callHref}
                    className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                    style={callBtn.style}
                  >
                    <span>{callLabel}</span>
                    <Phone size={16} aria-hidden />
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </article>
      </Mark>

      {adviceItems.length > 0 ? (
        <section className="bp-section bp-sd-cards-section">
          <div className="bp-wrap">
            {post.moreHeading ? <h2 className="bp-display bp-sd-sec-title">{String(post.moreHeading)}</h2> : null}
            <div className="bp-sd-photo-row">
              {adviceItems.map((item: Record<string, unknown>, idx: number) => {
                const href = isPreview
                  ? "/theme-preview/plumber?pf=blog-post&showcase=1"
                  : link(item.linkUrl);
                const cardInner = (
                  <>
                    {item.photo ? (
                      <div className="bp-sd-photo-media">
                        <img
                          src={String(item.photo)}
                          alt={String(item.photoAlt || item.title || "")}
                          className="bp-sd-photo-img"
                        />
                      </div>
                    ) : null}
                    <h3 className="bp-display bp-sd-photo-title">{String(item.title)}</h3>
                  </>
                );
                return href ? (
                  <Link key={idx} href={href} className="bp-sd-photo-card">
                    {cardInner}
                  </Link>
                ) : (
                  <div key={idx} className="bp-sd-photo-card bp-sd-photo-card--static">
                    {cardInner}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <ReviewsQuoteSection />
    </>
  );
}
