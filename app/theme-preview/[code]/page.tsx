import React from "react";
import { notFound } from "next/navigation";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { mapTokensToLegacyThemeSettings } from "@/components/themes/shared/tokens";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorefrontCatalog, getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { buildThemeFixture } from "@/tests/themes/fixture";
import { applyShowcase, type ThemeShowcase } from "@/lib/themes/showcase";
import {
  isShowcaseOnlyRequest,
  sanitizePreviewParams,
  type PreviewAccess,
} from "@/lib/themes/previewAccess";
import { ThemePreviewClient } from "./ThemePreviewClient";

export const dynamic = "force-dynamic";

async function canAccessPreview(isShowcaseOnly: boolean): Promise<PreviewAccess> {
  if (process.env.NODE_ENV !== "production") {
    return { allowed: true, isAdmin: true };
  }
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { allowed: false, isAdmin: false };

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.is_admin === true) {
      return { allowed: true, isAdmin: true };
    }

    if (!isShowcaseOnly) {
      return { allowed: false, isAdmin: false };
    }

    const { data: ownedStore } = await supabase
      .from("stores")
      .select("id")
      .eq("owner_id", user.id)
      .limit(1)
      .maybeSingle();

    return { allowed: Boolean(ownedStore), isAdmin: false };
  } catch {
    return { allowed: false, isAdmin: false };
  }
}

export default async function ThemePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  const sp = await searchParams;
  const storeSubdomain =
    typeof sp.store === "string" ? sp.store.trim().toLowerCase() : "";
  const isShowcaseOnly = isShowcaseOnlyRequest(sp);

  const access = await canAccessPreview(isShowcaseOnly);
  if (!access.allowed) notFound();

  const themeDef = getThemeByCode(code);
  if (!themeDef) notFound();

  const {
    productCount,
    categoryCount,
    currency,
    showLogo,
    page,
    tokenOverrides,
    urlSectionOverrides,
    productId,
    isSiteModePreview,
  } = sanitizePreviewParams(access, sp);

  // ?showcase=1 renders the theme with its own demo brand and photos (picker screenshots).
  let showcase: ThemeShowcase | null = null;
  if (sp.showcase === "1" && !storeSubdomain) {
    try {
      showcase = ((await import(`@/themes/${themeDef.code}/showcase`)) as { showcase: ThemeShowcase })
        .showcase;
    } catch {
      showcase = null;
    }
  }
  const sectionOverrides: Record<string, unknown> = { ...(showcase?.sections ?? {}) };
  for (const [id, value] of Object.entries(urlSectionOverrides)) {
    sectionOverrides[id] =
      value && typeof value === "object"
        ? { ...((sectionOverrides[id] as object) ?? {}), ...(value as object) }
        : value;
  }

  const resolved = mergeThemeConfigWithDefaults(themeDef, {
    tokens: tokenOverrides,
    sections: sectionOverrides as any,
  });

  const settings = {
    ...mapTokensToLegacyThemeSettings(resolved.tokens),
    ...tokenOverrides,
  };

  const sections = themeDef.editableSections.map((def) => ({
    id: def.id,
    type: def.type,
    ...(resolved.sections[def.id] || {}),
  }));

  let previewData: ReturnType<typeof buildThemeFixture>;

  if (storeSubdomain) {
    let storefront = null;
    let customPageRow: {
      title: string;
      slug: string;
      content_json: unknown;
      content: string | null;
    } | null = null;

    try {
      const access = await getStorefrontRequest(storeSubdomain);
      storefront = await getStorefrontCatalog(storeSubdomain);
      if (access?.client && storefront) {
        const { data } = await access.client
          .from("store_pages")
          .select("title, slug, content_json, content")
          .eq("store_id", storefront.config.store.id)
          .eq("is_published", true)
          .order("nav_order", { ascending: true })
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        customPageRow = data;
      }
    } catch {
      storefront = null;
    }

    if (!storefront) notFound();

    const realStore = storefront.config.store;
    const realCurrency =
      typeof sp.currency === "string" && sp.currency
        ? sp.currency
        : realStore.currency || "GBP";

    const fallbackSections = customPageRow
      ? Array.isArray(customPageRow.content_json) && customPageRow.content_json.length > 0
        ? customPageRow.content_json
        : [
            {
              id: "preview-page-richtext",
              type: "rich_text",
              heading: customPageRow.title,
              body: customPageRow.content || "",
            },
          ]
      : [];

    previewData = {
      store: {
        id: realStore.id,
        name: realStore.name,
        subdomain: realStore.subdomain,
        logo_url: sp.logo === "0" ? null : realStore.logo_url ?? null,
        currency: realCurrency,
        description: realStore.description ?? "",
        social_links: realStore.social_links ?? {},
      } as any,
      products: storefront.products as any,
      categories: storefront.categories as any,
      headerPages: storefront.headerPages,
      footerPages: storefront.footerPages,
      customPage: {
        title: customPageRow?.title || realStore.name,
        slug: customPageRow?.slug || "about",
        content_json: fallbackSections as any,
      },
    };
  } else {
    const baseFixture = buildThemeFixture({
      productCount: Number.isFinite(productCount) ? productCount : 12,
      categoryCount: Number.isFinite(categoryCount) ? categoryCount : 4,
      currency,
      showLogo,
    });
    previewData = showcase ? applyShowcase(baseFixture, showcase) : baseFixture;
  }

  if (isSiteModePreview) {
    previewData = {
      ...previewData,
      store: {
        ...previewData.store,
        current_plan_name: "entry-website",
        isSiteMode: true,
      } as any,
    };
  }

  return (
    <ThemePreviewClient
      themeCode={themeDef.code}
      page={page}
      productId={productId}
      fixture={previewData}
      settings={settings}
      sections={isSiteModePreview ? [] : sections}
    />
  );
}
