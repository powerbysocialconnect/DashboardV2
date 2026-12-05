import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveStorefrontHostGate } from "@/lib/storefront/resolveHostGate";
import { isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { getStoreOrigin } from "@/lib/stores/origin";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host") || "";
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

  if (host) {
    const supabase = await createServerSupabaseClient();
    const gate = await resolveStorefrontHostGate(supabase, host).catch(() => undefined);
    if (gate === undefined || (gate && !isStorePubliclyAccessible(gate.effective_state))) {
      return {
        rules: [{ userAgent: "*", disallow: "/" }],
      };
    }

    const resolved = gate;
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
