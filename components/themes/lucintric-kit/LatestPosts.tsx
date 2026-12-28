"use client";

import React from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { usePageHref } from "./links";
import PostTiles from "./PostTiles";
import { ArrowLink } from "./ArrowLink";

/** The newest (or chosen) blog posts. Only drawn on plans with the blog. */
export default function LatestPosts({ s }: { s: KitSection }) {
  const { store, posts = [], isPreview, themeDef } = useStorefront();
  const pageHref = usePageHref();
  const view = latestPostsView({
    posts,
    setting: s.limit,
    order: s.order,
    chosen: s.chosen,
    planName: store?.current_plan_name,
    isPreview: Boolean(isPreview),
    themeCode: themeDef?.code,
    sampleKind: "store",
  });
  if (!view.show) return null;

  return (
    <section className="lc-journal-home lc-wrap">
      {str(s.title) ? (
        <h2 className="lc-h2" {...editable(isPreview, "title")}>
          {str(s.title)}
        </h2>
      ) : null}
      {view.note && !store?.isShowcase ? (
        <p className="lc-posts-note" role="note">
          {view.note}
        </p>
      ) : null}
      <PostTiles posts={view.posts} />
      <ArrowLink href={pageHref("/blog")} label={str(s.linkLabel)} field="linkLabel" />
    </section>
  );
}
