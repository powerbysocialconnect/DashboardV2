"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getSnapshot = () => window.location.host;
/** Server and first hydration render: no host, so the link stays in its production form. */
const getServerSnapshot = () => "";

/** The host the dashboard is served from ("localhost:5423", "dashboard.pixeocommerce.com"). */
export function useCurrentHost(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
