"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { latestPostsView } from "@/lib/blog/latestPosts";
import PostTiles from "./PostTiles";

/** The newest (or chosen) blog posts. Only drawn on plans with the blog. */
export default function LatestPosts({ s }: { s: KitSection }) {
  const { store, posts = [], isPreview, themeDef } = useStorefront();
  const getStoreLink = useStoreLink();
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
    <section className="pg-section kit-wrap">
      <div className="pg-posts-head">
        {str(s.title) ? (
          <h2 className="pg-posts-title pc-heading" {...editable(isPreview, "title")}>
            {str(s.title)}
          </h2>
        ) : null}
        {str(s.linkLabel) ? (
          <Link href={getStoreLink("/blog")} className="pg-posts-all">
            <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
          </Link>
        ) : null}
      </div>
      {view.note && !store?.isShowcase ? (
        <p className="pg-posts-note" role="note">
          {view.note}
        </p>
      ) : null}
      <PostTiles posts={view.posts} />
    </section>
  );
}
