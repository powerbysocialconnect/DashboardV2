"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const never = () => () => {};

/** The page being viewed, for underlining its menu link. Empty until the page has loaded:
 *  on a store's own domain the server knows the page by a different address than the browser. */
export function useHere(): string {
  const pathname = usePathname();
  const loaded = useSyncExternalStore(never, () => true, () => false);
  return loaded ? pathname ?? "" : "";
}
