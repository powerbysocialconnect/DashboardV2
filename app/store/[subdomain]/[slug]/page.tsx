import { Metadata } from "next";
import { applyPageVisibility } from "@/lib/stores/pageVisibility";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { PageSectionsRenderer } from "@/components/themes/sections/SectionRenderer";
import type { StorePage } from "@/types/database";
import { lookupStoreRedirect } from "@/lib/imports/resolveStoreRedirect";
import { THEME_PORTFOLIO_VIEWS } from "@/components/portfolio/themeViews";
import WorkView from "@/components/portfolio/WorkView";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { loadProjects, projectCategories } from "@/lib/portfolio/loadProjects";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import {
  resolveNewsletterAllowed,
  stripNewsletterLink,
  withoutNewsletterSections,
} from "@/lib/themes/newsletterPlanLock";

interface PageProps {
  params: Promise<{ subdomain: string; slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const { store, client: supabase } = access;

  // Fetch the page for metadata
  const isPreview = searchParams.preview === "true" && await access.isAdmin();
  const query = supabase
    .from("store_pages")
    .select("title, seo_title, seo_description")
    .eq("store_id", store.id)
    .eq("slug", params.slug);

  applyPageVisibility(query, isPreview);

  const { data: page } = await query.maybeSingle();

  if (!page) {
    return { title: `${store.name} - Page Not Found` };
  }

  return {
    title: page.seo_title || `${page.title} — ${store.name}`,
    description:
      page.seo_description ||
      `${page.title} at ${store.name}`,
    openGraph: {
      title: page.seo_title || page.title,
      description: page.seo_description || undefined,
      type: "website",
    },
  };
}

export default async function StorePageRoute(props: PageProps) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();
  const supabase = access.client;

  const { config, products, headerPages, footerPages } = storefront;
  const store = config.store;
  const isPreview = searchParams.preview === "true" && await access.isAdmin();

  // Fetch the page — scoped to THIS store only
  const query = supabase
    .from("store_pages")
    .select("*")
    .eq("store_id", store.id)
    .eq("slug", params.slug);

  // Hidden pages are "not found" for visitors (one shared rule).
  applyPageVisibility(query, isPreview);

  const { data: pageData } = await query.maybeSingle();

  if (!pageData) {
    const redirectTo = await lookupStoreRedirect(supabase, store.id, `/${params.slug}`);
    if (redirectTo) {
      const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
      permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}${redirectTo}`);
    }
    notFound();
  }

  const page = pageData as StorePage;

  // The "work" page of a website shows the owner's projects. Themes get them through the shell; a
  // theme with no Work view of its own gets the default grid under the page.
  const themeCode = config.themeConfig?.theme_code || "core";
  const projects = access.isSiteMode && params.slug === "work" ? await loadProjects(supabase, store.id) : undefined;
  const GridView = projects?.length && !THEME_PORTFOLIO_VIEWS[themeCode]?.Work ? WorkView : null;

  // Newsletter in saved page content follows the same plan lock as the homepage.
  const newsletterAllowed = await resolveNewsletterAllowed(store);
  const pageSectionsForPlan = newsletterAllowed
    ? page.content_json || []
    : stripNewsletterLink(withoutNewsletterSections(page.content_json || []));

  return (
    <ThemeShell
      themeCode={config.themeConfig?.theme_code || "core"}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={{
        ...store,
        current_plan_name: access.store.current_plan_name,
        isSiteMode: access.isSiteMode,
        currency: store.currency || "GBP",
      }}
      products={access.isSiteMode ? [] : products}
      headerPages={headerPages}
      footerPages={footerPages}
      isSiteMode={access.isSiteMode}
      projects={projects}
    >
      {/* Draft Preview Banner */}
      {!page.is_published && isPreview && (
        <div className="bg-amber-400 py-2 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-black">
          ⚠ Draft Preview — This page is not published
        </div>
      )}

      {/* Page Sections */}
      <PageSectionsRenderer sections={pageSectionsForPlan} title={page.title} titleElsewhere={Boolean(projects?.length)} singleTitle={["repvale", "pegandgable", "stillblock"].includes(String(themeCode))} />
      {GridView && projects && (
        <GridView
          projects={projects}
          categories={projectCategories(projects)}
          linked={projectPagesAllowed(access.store.current_plan_name, access.isSiteMode)}
        />
      )}
    </ThemeShell>
  );
}
