"use client";

import { createContext, useContext } from "react";

/** True for a website-only plan, worked out once by the dashboard layout from the effective plan. */
export const SiteModeContext = createContext(false);

export const useDashboardSiteMode = () => useContext(SiteModeContext);
