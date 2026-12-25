"use client";

import { createContext, useContext } from "react";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { getPlan } from "@/lib/billing/plans";
import { planHasBlog } from "@/lib/blog/plan";
import { bookingsLiveFromSettings, isBookPath } from "@/lib/bookings/live";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import type { Content } from "./content";
import { pageAvailable, type MenuKey } from "./menu";

export type PageKey = "home" | "about" | "services" | "work" | "project" | "contact" | "blog" | "blog-post";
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

export function usePlumber() {
  const content = useContext(ContentContext);
  const { store, headerPages, footerPages, settings, isPreview, isSiteMode, projects: ownedProjects, posts } = useStorefront();
  const storeLink = useStoreLink();

  const maxPages = getPlan(store?.current_plan_name).maxPages;
  const isEntry = Boolean(isSiteMode) && maxPages !== null && maxPages <= 3;

  const published = new Set([...headerPages, ...footerPages].map((p) => String(p.slug || "")));
  const blog = !isSiteMode || planHasBlog(store?.current_plan_name);
  const book = bookingsLiveFromSettings(settings);
  const hasPage = (key: MenuKey) => pageAvailable(key, { isEntry, isPreview: Boolean(isPreview), published, blog, book });
  const projectPages = projectPagesAllowed(store?.current_plan_name, Boolean(isSiteMode));

  const link = (raw: unknown): string => {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    const basePath = value.split("#")[0].split("?")[0] || "/";
    const key = isBookPath(value) ? "book" : (Object.keys(PAGE_PATHS) as MenuKey[]).find((k) => PAGE_PATHS[k] === basePath);
    if (key && !hasPage(key)) return "";
    return storeLink(value);
  };

  return { content, store, isPreview: Boolean(isPreview), isEntry, projectPages, ownedProjects, posts, hasPage, link };
}
