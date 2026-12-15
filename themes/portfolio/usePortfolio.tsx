"use client";

import { createContext, useContext } from "react";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { getPlan } from "@/lib/billing/plans";
import type { Content } from "./content";
import { useProjects, type PortfolioProject } from "./projects";
import { pageAvailable, type MenuKey } from "./menu";

export type PageKey = "home" | "about" | "services" | "work" | "project" | "contact";
export type { MenuKey };

export const PAGE_PATHS: Record<MenuKey, string> = {
  home: "/",
  about: "/about",
  services: "/services",
  work: "/work",
  contact: "/contact",
};

const ContentContext = createContext<Content>({});
export const ContentProvider = ContentContext.Provider;

export function usePortfolio() {
  const content = useContext(ContentContext);
  const { store, headerPages, footerPages, isPreview, isSiteMode } = useStorefront();
  const storeLink = useStoreLink();
  const projects: PortfolioProject[] = useProjects(Boolean(isPreview));

  const maxPages = getPlan(store?.current_plan_name).maxPages;
  /** Entry Website: 3 pages (Home, Work, Contact). Bigger plans show all six. */
  const isEntry = Boolean(isSiteMode) && maxPages !== null && maxPages <= 3;

  const published = new Set([...headerPages, ...footerPages].map((p) => String(p.slug || "")));
  const hasPage = (key: MenuKey) => pageAvailable(key, { isEntry, isPreview: Boolean(isPreview), published });

  /** Store link for an owner's address; "" when it points at a page this site does not have. */
  const link = (raw: unknown): string => {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    const key = (Object.keys(PAGE_PATHS) as MenuKey[]).find((k) => PAGE_PATHS[k] === value);
    if (key && !hasPage(key)) return "";
    return storeLink(value);
  };

  // TODO(kai/portfolio-projects): once the /work/<project> route is wired and Sage has passed it, set this
  // to `!isEntry` so Premium and above open real project pages. Until then no live card links to a route
  // that does not exist: cards open the picture viewer on the Work page. The preview keeps the demo's pages.
  const projectPages = Boolean(isPreview) && !isEntry;
  const projectLink = (project: PortfolioProject) =>
    projectPages ? storeLink(`/work/${project.slug}`) : storeLink(`/work#${project.slug}`);

  return { content, store, isPreview: Boolean(isPreview), isEntry, projectPages, projects, hasPage, link, projectLink };
}
