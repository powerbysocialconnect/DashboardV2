import React from "react";
import { notFound } from "next/navigation";
import { getThemeByCode } from "@/lib/themes/registry";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStorefrontCatalog, getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { buildThemeFixture } from "@/tests/themes/fixture";
import { applyShowcase, type ThemeShowcase } from "@/lib/themes/showcase";
import {
  decodeBase64StringArray,
  isShowcaseOnlyRequest,
  sanitizePreviewLogoUrl,
  sanitizePreviewParams,
  type PreviewAccess,
} from "@/lib/themes/previewAccess";
import { loadProjects, type ProjectSummary } from "@/lib/portfolio/loadProjects";
import { loadPostPool, type PostSummary } from "@/lib/blog/loadPosts";
import { resolvePreviewDraft } from "@/lib/themes/previewDraft";
import { bookingsLiveFromSettings } from "@/lib/bookings/live";
import { ThemePreviewClient } from "./ThemePreviewClient";

export const dynamic = "force-dynamic";

async function canAccessPreview(
  isShowcaseOnly: boolean,
  storeSubdomain: string
): Promise<PreviewAccess> {
  if (process.env.NODE_ENV !== "production") {
    return { allowed: true, isAdmin: true, canEditDraft: true };
  }
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { allowed: false, isAdmin: false, canEditDraft: false };

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.is_admin === true) {
      return { allowed: true, isAdmin: true, canEditDraft: true };
    }

    if (storeSubdomain) {
      const { data: ownedStore } = await supabase
        .from("stores")
        .select("id")
        .eq("owner_id", user.id)
        .eq("subdomain", storeSubdomain)
        .maybeSingle();
      if (ownedStore) {
        return { allowed: true, isAdmin: false, canEditDraft: true };
      }
      return { allowed: false, isAdmin: false, canEditDraft: false };
    }

    const { data: anyOwnedStore } = await supabase
      .from("stores")
      .select("id")
      .eq("owner_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!anyOwnedStore) {
      return { allowed: false, isAdmin: false, canEditDraft: false };
    }

    return {
      allowed: true,
      isAdmin: false,
      canEditDraft: !isShowcaseOnly,
    };
  } catch {
    return { allowed: false, isAdmin: false, canEditDraft: false };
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

  const access = await canAccessPreview(isShowcaseOnly, storeSubdomain);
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
  // A theme whose demo is `byDefault` shows it on the plain preview too (?showcase=0 turns it off).
  let showcase: ThemeShowcase | null = null;
  if (sp.showcase !== "0" && !storeSubdomain) {
    try {
      const demo = ((await import(`@/themes/${themeDef.code}/showcase`)) as { showcase: ThemeShowcase })
        .showcase;
      if (sp.showcase === "1" || demo.byDefault) showcase = demo;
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

  const requestedOrder =
    access.isAdmin || access.canEditDraft
      ? decodeBase64StringArray(typeof sp.order === "string" ? sp.order : undefined)
      : [];
  const previewLogoUrl =
    access.isAdmin || access.canEditDraft ? sanitizePreviewLogoUrl(sp.logoUrl) : null;

  const { settings, sections } = resolvePreviewDraft(
    themeDef,
    {
      tokens: tokenOverrides,
      sections: sectionOverrides as Record<string, Record<string, unknown>>,
      order: requestedOrder,
    },
    access.isAdmin
  );

  let previewData: ReturnType<typeof buildThemeFixture>;
  // The real website's "bookings live" flag, so the Book link shows in the editor too.
  let bookingsLive = false;

  if (storeSubdomain) {
    let storefront = null;
    let projects: ProjectSummary[] = [];
    let posts: PostSummary[] = [];
    // The website's real plan, so blog parts (Latest posts, Blog link) follow it in the editor too.
    let planName: string | null = null;
    let customPageRow: {
      title: string;
      slug: string;
      content_json: unknown;
      content: string | null;
    } | null = null;

    // ?pageSlug=<address> previews one owner page (theme editor "Add page"); drafts only for people who may edit.
    const wantedPageSlug =
      page === "page" && typeof sp.pageSlug === "string" && /^[a-z0-9-]{1,80}$/.test(sp.pageSlug) ? sp.pageSlug : "";
    const mayPreviewDrafts = access.isAdmin || access.canEditDraft;
    try {
      const access = await getStorefrontRequest(storeSubdomain);
      planName = access?.store?.current_plan_name ?? null;
      storefront = await getStorefrontCatalog(storeSubdomain);
      if (access?.client && storefront) {
        let pageQuery = access.client
          .from("store_pages")
          // store_pages has no text column: the parts live in content_json.
          .select("title, slug, content_json")
          .eq("store_id", storefront.config.store.id);
        if (wantedPageSlug) {
          pageQuery = pageQuery.eq("slug", wantedPageSlug);
          if (!mayPreviewDrafts) pageQuery = pageQuery.eq("is_published", true);
        } else {
          pageQuery = pageQuery.eq("is_published", true);
        }
        const { data } = await pageQuery
          .order("nav_order", { ascending: true })
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        customPageRow = data;
        // The owner's visible projects, so the editor preview shows the real ones (Dashboard > Projects).
        if (themeDef.websiteOnly) {
          projects = await loadProjects(access.client, storefront.config.store.id);
        }
        // Real published posts for "Latest posts"; the section falls back to samples when there are none.
        if (themeDef.websiteOnly || themeDef.editableSections.some((s) => s.id === "latest_posts")) {
          posts = await loadPostPool(access.client, storefront.config.store.id);
        }
      }
    } catch {
      storefront = null;
    }

    if (!storefront) notFound();

    bookingsLive = bookingsLiveFromSettings({ ...storefront.config.effectiveThemeSettings });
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
              body: "",
            },
          ]
      : [];

    previewData = {
      store: {
        id: realStore.id,
        name: realStore.name,
        subdomain: realStore.subdomain,
        logo_url:
          previewLogoUrl !== null
            ? previewLogoUrl
            : sp.logo === "0"
            ? null
            : realStore.logo_url ?? null,
        currency: realCurrency,
        description: realStore.description ?? "",
        social_links: realStore.social_links ?? {},
        ...(planName ? { current_plan_name: planName } : {}),
        ...("stall" in realStore ? { stall: realStore.stall } : {}),
      } as any,
      products: storefront.products as any,
      categories: storefront.categories as any,
      headerPages: storefront.headerPages,
      footerPages: storefront.footerPages,
      projects,
      posts,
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
    if (previewLogoUrl !== null) {
      previewData = {
        ...previewData,
        store: {
          ...previewData.store,
          logo_url: previewLogoUrl,
        },
      };
    }
  }

  if (isSiteModePreview) {
    previewData = {
      ...previewData,
      store: {
        ...previewData.store,
        // A real website keeps its own plan; the theme demo (no website yet) stands in as a plain website plan.
        current_plan_name: (previewData.store as any)?.current_plan_name || "entry-website",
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
      bookingsLive={bookingsLive}
      sections={isSiteModePreview ? [] : sections}
      acceptsDraft={(access.isAdmin || access.canEditDraft === true) && !isSiteModePreview}
      waitForDraft={sp.live === "1"}
      trustedDraft={access.isAdmin}
    />
  );
}
