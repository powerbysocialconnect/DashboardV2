"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import PostCard from "@/components/blog/PostCard";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { latestPostsSpans, latestPostsView } from "@/lib/blog/latestPosts";
import type { PostSummary } from "@/lib/blog/loadPosts";
import { ActionButton, SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

export function LocalServiceLatestPosts({
  data,
  isPreview,
  sectionId = "latest_posts",
  label = "Latest posts",
  link,
  blogOpen,
  posts: postsProp,
  surface = false,
  className = "",
}: LocalServiceSectionProps & {
  /** Whether the Blog page is published/open on the live website. */
  blogOpen?: boolean;
  posts?: PostSummary[];
}) {
  const { store, posts: framePosts, themeCode, isPreview: framePreview } = useStorefront();
  const preview = Boolean(isPreview ?? framePreview);
  const resolvedPosts = postsProp ?? framePosts ?? [];

  if (data.enabled === false) return null;
  if (!preview && blogOpen === false) return null;

  const view = latestPostsView({
    posts: resolvedPosts,
    setting: data.limit,
    order: data.order,
    chosen: data.chosen,
    planName: store?.current_plan_name,
    isPreview: preview,
    themeCode,
  });

  if (!view.show || view.posts.length === 0) return null;

  const blogHref = link ? link("/blog") : "/blog";
  const spans = latestPostsSpans(view.posts.length);

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={preview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-head">
            {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
            {data.title ? <h2 className="pc-ls-heading">{data.title}</h2> : null}
            {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}
          </div>

          <div className="pc-ls-grid">
            {view.posts.map((post, i) => {
              const span = spans[i] ? Math.min(3, Math.max(1, Math.round(spans[i] / 4))) : 1;
              return (
                <div key={post.id} className={span > 1 ? `pc-ls-post-span-${span}` : undefined}>
                  <PostCard post={post} />
                </div>
              );
            })}
          </div>

          {data.buttonLabel && blogHref ? (
            <div style={{ marginTop: "2rem" }}>
              <ActionButton
                href={blogHref}
                label={String(data.buttonLabel)}
                data={data}
                labelKey="buttonLabel"
                slot="second"
                icon={<ArrowRight size={16} aria-hidden />}
              />
            </div>
          ) : null}
        </div>
      </section>
    </SectionMark>
  );
}
