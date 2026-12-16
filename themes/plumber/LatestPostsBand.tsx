"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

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
  const { content, posts, store, isPreview, link } = usePlumber();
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
      <section className="bp-section">
        <div className="bp-wrap">
          {s.eyebrow ? <p className="bp-mono">{s.eyebrow}</p> : null}
          {s.title ? <h2 className="bp-display bp-h2">{s.title}</h2> : null}
          {s.intro ? <p className="bp-section-intro">{s.intro}</p> : null}
          {view.note && isPreview && !isShowcase ? <p className="bp-editor-note">{view.note}</p> : null}

          <div className="bp-posts-grid">
            {view.posts.map((post) => {
              const cat = post.category?.name || "Journal";
              const date = formatPostDate(post.publishedAt);
              const meta = [cat, date].filter(Boolean).join(" · ");
              const href = link(`/blog/${post.slug}`);

              return (
                <Link key={post.id} href={href || "#"} className="bp-post-card">
                  <div className="bp-post-media">
                    {post.coverUrl ? (
                      <img src={post.coverUrl} alt={post.coverAlt || post.title} />
                    ) : null}
                  </div>
                  <div className="bp-post-body">
                    {meta ? <p className="bp-mono bp-post-meta">{meta}</p> : null}
                    <h3 className="bp-display bp-card-title">{post.title}</h3>
                  </div>
                </Link>
              );
            })}
          </div>
          {s.buttonLabel && link("/blog") ? (
            <div className="bp-posts-cta">
              <Link className="bp-link-underline" href={link("/blog")}>
                {String(s.buttonLabel)}
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </Mark>
  );
}
