import "server-only";

import { headers } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorefrontSessionRole } from "@/lib/storefront/storefrontSession";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";

/** "" on a store's own host (the proxy rewrites), "/store/<subdomain>" on the platform address. */
export async function storePathPrefix(subdomain: string): Promise<string> {
  return (await headers()).get("x-store-pathname") ? "" : `/store/${subdomain}`;
}

/** True for the store's owner and for platform admins: they may preview unpublished posts. */
export async function canPreviewPosts(ownerId: string | null): Promise<boolean> {
  return Boolean(await getStorefrontSessionRole(await createServerSupabaseClient(), { owner_id: ownerId }));
}

export async function publicStoreOrigin(store: { id: string; subdomain: string }): Promise<string> {
  return getPrimaryStoreOrigin(createAdminClient(), store);
}

/** JSON for a <script type="application/ld+json"> tag: "<" is escaped so text can never close the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
