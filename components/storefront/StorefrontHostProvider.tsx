"use client";

import React, { createContext, useContext } from "react";

const StorefrontHostContext = createContext<boolean>(false);

/**
 * Tells client components under `app/store/[subdomain]/layout.tsx` whether the
 * visitor is on the store's own host (subdomain or custom domain) so generated
 * links use clean short URLs ("/collections/all") instead of "/store/<sub>/...".
 */
export function StorefrontHostProvider({
  shortUrls,
  children,
}: {
  shortUrls: boolean;
  children: React.ReactNode;
}) {
  return (
    <StorefrontHostContext.Provider value={shortUrls}>
      {children}
    </StorefrontHostContext.Provider>
  );
}

export function useStorefrontShortUrls(): boolean {
  return useContext(StorefrontHostContext);
}
