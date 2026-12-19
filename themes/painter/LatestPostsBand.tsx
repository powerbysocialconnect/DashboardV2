"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Mark } from "./parts";
import { usePainter } from "./usePainter";

function formatPostDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function LatestPostsBand() {
  const { content, posts, store, isPreview, link } = usePainter();
  const { themeCode } = useStorefront();
  const search = useSearchParams();
  const isShowcase = search?.get("showcase") === "1";
  const s = content.latest_posts ?? {};
  if (s.enabled === false) return null;

  const view = latestPostsView({
    posts,
    setting: s.limit,
    order: s.order,
    chosen: s.chosen,
    planName: store?.current_plan_name,
    isPreview,
    themeCode,
  });

  if (!view.show || view.posts.length === 0) return null;

  return (
    <Mark id="latest_posts">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.eyebrow ? <p className="ao-mono">{s.eyebrow}</p> : null}
          {s.title ? <h2 className="ao-display ao-h2">{s.title}</h2> : null}
          {view.note && isPreview && !isShowcase ? <p className="ao-editor-note">{view.note}</p> : null}

          <div className="ao-posts-grid">
            {view.posts.map((post) => {
              const cat = post.category?.name || "Journal";
              const date = formatPostDate(post.publishedAt);
              const meta = [cat, date].filter(Boolean).join(" · ");
              const href = link(`/blog/${post.slug}`);

              return (
                <Link key={post.id} href={href || "#"} className="ao-post-card">
                  <div className="ao-post-media">
                    {post.coverUrl ? (
                      <img src={post.coverUrl} alt={post.coverAlt || post.title} />
                    ) : null}
                  </div>
                  <div className="ao-post-body">
                    {meta ? <p className="ao-mono ao-post-meta">{meta}</p> : null}
                    <h3 className="ao-display ao-card-title">{post.title}</h3>
                    {post.summary ? <p className="ao-card-desc ao-post-summary">{post.summary}</p> : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}
