"use client";

import { createContext, useContext } from "react";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { getPlan } from "@/lib/billing/plans";
import type { Content } from "./content";
import { useProjects, type PortfolioProject } from "./projects";

export type PageKey = "home" | "about" | "services" | "work" | "project" | "contact";
export type MenuKey = Exclude<PageKey, "project">;

export const PAGE_PATHS: Record<MenuKey, string> = {
  home: "/",
  about: "/about",
  services: "/services",
  work: "/work",
  contact: "/contact",
};
const ENTRY_PAGES: MenuKey[] = ["home", "work", "contact"];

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
  const hasPage = (key: MenuKey) => {
    if (isEntry && !ENTRY_PAGES.includes(key)) return false;
    return key === "home" || Boolean(isPreview) || published.has(key);
  };

  /** Store link for an owner's address; "" when it points at a page this site does not have. */
  const link = (raw: unknown): string => {
    const value = String(raw ?? "").trim();
    if (!value) return "";
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    const key = (Object.keys(PAGE_PATHS) as MenuKey[]).find((k) => PAGE_PATHS[k] === value);
    if (key && !hasPage(key)) return "";
    return storeLink(value);
  };

  /** Entry has no project pages: its cards jump to the project on the Work page. */
  const projectLink = (project: PortfolioProject) =>
    isEntry ? storeLink(`/work#${project.slug}`) : storeLink(`/work/${project.slug}`);

  return { content, store, isPreview: Boolean(isPreview), isEntry, projects, hasPage, link, projectLink };
}
