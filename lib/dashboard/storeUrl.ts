/** Public address of a store, used by the "View your store" button and the Setup Guide. */
export function getPublicStoreUrl(
  store: { subdomain?: string | null; custom_storefront_url?: string | null },
  currentHost?: string | null
): string | undefined {
  const custom = store.custom_storefront_url?.trim();
  if (custom) return custom.startsWith("http") ? custom : `https://${custom}`;
  const sub = store.subdomain?.trim();
  if (!sub) return undefined;
  // Local preview: stay on localhost so nobody lands on the live site by accident.
  const host = (currentHost || "").toLowerCase();
  if (host === "localhost" || host.startsWith("localhost:") || host.endsWith(".localhost") || host.includes(".localhost:")) {
    const port = host.includes(":") ? `:${host.split(":").pop()}` : "";
    return `http://${sub}.localhost${port}`;
  }
  return `https://${sub}.pixeocommerce.com`;
}
