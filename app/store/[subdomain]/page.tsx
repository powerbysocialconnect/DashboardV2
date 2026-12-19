import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { loadProjects } from "@/lib/portfolio/loadProjects";
import { loadHomePosts } from "@/lib/blog/loadHomePosts";
import { getThemeByCode } from "@/lib/themes/registry";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import ThemeRenderer from "@/components/themes/ThemeRenderer";
import { sanitizeLiveMetadataDescription } from "@/lib/themes/liveHonestWords";

interface PageProps {
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const store = access.store;

  const metaDescription = sanitizeLiveMetadataDescription(store.description, store.name);

  return {
    title: `${store.name}`,
    description: metaDescription,
    openGraph: {
      title: store.name,
      description: metaDescription,
      type: "website",
    },
  };
}

export default async function StorefrontPage(props: PageProps) {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();

  const { config, products, categories, headerPages, footerPages } = storefront;

  const themeToUse = config.themeConfig?.theme_code || "core";

  const projects = access.isSiteMode ? await loadProjects(access.client, access.store.id) : [];
  // Published posts for "Latest posts" (websites, and shop themes that have the section); only when the blog is open.
  const wantsPosts =
    access.isSiteMode || Boolean(getThemeByCode(themeToUse)?.editableSections.some((s) => s.id === "latest_posts"));
  const posts =
    wantsPosts && (await blogIsOpen(access))
      ? await loadHomePosts(access.client, access.store.id, config.effectiveHomepageLayout as unknown as Record<string, unknown>[])
      : [];

  return (
    <ThemeRenderer
      themeCode={themeToUse}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      sectionOverrides={config.sectionOverrides}
      products={access.isSiteMode ? [] : products}
      store={{
        ...config.store,
        // The catalog's store has no plan; themes need it to know which pages the plan includes.
        current_plan_name: access.store.current_plan_name,
        isSiteMode: access.isSiteMode,
        currency: config.store.currency || 'GBP',
      }}
      categories={access.isSiteMode ? [] : categories}
      headerPages={headerPages}
      footerPages={footerPages}
      isSiteMode={access.isSiteMode}
      projects={projects}
      posts={posts}
    />
  );
}
