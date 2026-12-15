/**
 * The "Blog" choice in the link picker (Menus, buttons and links in the editor). It is a built-in
 * address, not a database page, and is offered only on plans that include the blog.
 */
import { latestPostsAllowed } from "./latestPosts";

export interface BlogLinkTarget {
  type: "page";
  id: "blog";
  label: "Blog";
  href: "/blog";
  subtitle: "/blog";
  fixed: true;
}

/** Null when the plan has no blog, or when the owner's search does not match "blog". */
export function blogLinkTarget(planName: string | null | undefined, query = ""): BlogLinkTarget | null {
  if (!latestPostsAllowed(planName)) return null;
  const q = query.trim().toLowerCase();
  if (q && !"blog".includes(q) && !"/blog".includes(q)) return null;
  return { type: "page", id: "blog", label: "Blog", href: "/blog", subtitle: "/blog", fixed: true };
}
