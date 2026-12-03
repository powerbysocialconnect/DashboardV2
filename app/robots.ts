import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveStoreHostCached } from "@/lib/stores/hostname";
import { getStoreOrigin } from "@/lib/stores/origin";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

  if (host) {
    const supabase = await createServerSupabaseClient();
    const resolved = await resolveStoreHostCached(supabase, host);
    if (resolved) {
      const origin = getStoreOrigin({
        subdomain: resolved.subdomain,
        primaryDomain: resolved.primary_domain,
      });
      return {
        rules: [{ userAgent: "*", allow: "/", disallow: ["/cart", "/checkout", "/api/"] }],
        sitemap: `${origin}/sitemap.xml`,
      };
    }
  }

  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/", "/dashboard/", "/api/"] }],
    sitemap: `https://${rootDomain}/sitemap.xml`,
  };
}
