"use client";

import { createContext, useContext } from "react";
import { siteWords } from "@/lib/dashboard/siteWords";

/** True for a website-only plan, worked out once by the dashboard layout from the effective plan. */
export const SiteModeContext = createContext(false);

export const useDashboardSiteMode = () => useContext(SiteModeContext);

/** "website"/"store" words for the current dashboard, see lib/dashboard/siteWords.ts. */
export const useSiteWords = () => siteWords(useContext(SiteModeContext));
