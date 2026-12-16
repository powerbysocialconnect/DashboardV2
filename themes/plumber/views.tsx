"use client";

import React from "react";
import type { BlogListViewProps } from "@/components/blog/BlogListView";
import type { PostViewProps } from "@/components/blog/PostView";
import type { ProjectViewProps, WorkViewProps } from "@/components/portfolio/themeViews";
import BlogPage from "./BlogPage";
import BlogPostPage from "./BlogPostPage";
import ProjectPage from "./ProjectPage";
import WorkPage from "./WorkPage";

/** /work/<project> on a live site: the owner's project in the Plumber theme's own look. */
export default function PlumberProjectView(props: ProjectViewProps) {
  return <ProjectPage {...props} />;
}

/** /work when the owner has no page of their own at that address. The projects come from the shell. */
export function PlumberWorkView(_props: WorkViewProps) {
  return <WorkPage />;
}

/** /blog and /blog/category/<slug> on a live site in the Plumber theme's own look. */
export function PlumberBlogListView(props: BlogListViewProps) {
  return <BlogPage live={props} />;
}

/** /blog/<slug> on a live site in the Plumber theme's own look. */
export function PlumberPostView(props: PostViewProps) {
  return <BlogPostPage live={props} />;
}
