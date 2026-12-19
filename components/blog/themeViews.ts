import type { ComponentType } from "react";
import type { BlogListViewProps } from "./BlogListView";
import type { PostViewProps } from "./PostView";
import { PlumberBlogListView, PlumberPostView } from "@/themes/plumber/views";

/**
 * A theme that wants its own look for /blog and /blog/<slug> registers client components here,
 * keyed by theme code. Themes without an entry get the default BlogListView / PostView.
 */
export const THEME_BLOG_VIEWS: Record<
  string,
  { List?: ComponentType<BlogListViewProps>; Post?: ComponentType<PostViewProps> }
> = {
  plumber: { List: PlumberBlogListView, Post: PlumberPostView },
};
