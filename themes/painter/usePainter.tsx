"use client";

import { createContext, useContext } from "react";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { getPlan } from "@/lib/billing/plans";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { planHasBlog } from "@/lib/blog/plan";
import { bookingsLiveFromSettings, isBookPath } from "@/lib/bookings/live";
import type { Content } from "./content";
import { useProjects, type PainterProject } from "./projects";
import { pageAvailable, type MenuKey } from "./menu";

export type PageKey = "home" | "about" | "services" | "work" | "project" | "contact";
export type { MenuKey };

export const PAGE_PATHS: Record<MenuKey, string> = {
  home: "/",
  about: "/about",
  services: "/services",
  work: "/work",
  contact: "/contact",
  blog: "/blog",
  book: "/book",
};

const ContentContext = createContext<Content>({});
export const ContentProvider = ContentContext.Provider;

export function usePainter() {
  const content = useContext(ContentContext);
  const { store, headerPages, footerPages, settings, isPreview, isSiteMode, projects: owned, posts } = useStorefront();
  const storeLink = useStoreLink();
  const { projects, isSample }: { projects: PainterProject[]; isSample: boolean } = useProjects(owned);

  const maxPages = getPlan(store?.current_plan_name).maxPages;
  /** Entry Website: 3 pages (Home, Work, Contact). Bigger plans show all six. */
  const isEntry = Boolean(isSiteMode) && maxPages !== null && maxPages <= 3;

  const published = new Set([...headerPages, ...footerPages].map((p) => String(p.slug || "")));
  // A website shows Blog only on a plan with the blog; a shop on this theme keeps its blog.
  const blog = !isSiteMode || planHasBlog(store?.current_plan_name);
  const book = bookingsLiveFromSettings(settings);
  const hasPage = (key: MenuKey) => pageAvailable(key, { isEntry, isPreview: Boolean(isPreview), published, blog, book });

  /** Store link for an owner's address; "" when it points at a page this site does not have. */
  const link = (raw: unknown): string => {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    const key = isBookPath(value) ? "book" : (Object.keys(PAGE_PATHS) as MenuKey[]).find((k) => PAGE_PATHS[k] === value);
    if (key && !hasPage(key)) return "";
    return storeLink(value);
  };

  // Project pages (/work/<project>) start above the Entry plan, the same rule the platform route uses.
  // Entry cards open the picture viewer on the Work page instead, so no card links to a 404.
  // On a live site the sample projects have no page of their own, so they open in the viewer on every plan.
  const projectPages = projectPagesAllowed(store?.current_plan_name, Boolean(isSiteMode)) && (!isSample || Boolean(isPreview));
  const projectLink = (project: PainterProject) =>
    projectPages ? storeLink(`/work/${project.slug}`) : storeLink(`/work#${project.slug}`);

  return { content, store, isPreview: Boolean(isPreview), isEntry, projectPages, projects, isSampleProjects: isSample, posts, hasPage, link, projectLink };
}
