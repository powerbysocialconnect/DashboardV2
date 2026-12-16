import { Metadata } from "next";
import { notFound } from "next/navigation";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import BlogListView from "@/components/blog/BlogListView";
import { THEME_BLOG_VIEWS } from "@/components/blog/themeViews";
import { loadPostsPage, loadUsedCategories } from "@/lib/blog/loadPosts";
import { loadProjects } from "@/lib/portfolio/loadProjects";
import { DEFAULT_UI_STRINGS } from "@/lib/themes/uiStrings";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  return {
    title: `${DEFAULT_UI_STRINGS.blog} | ${access.store.name}`,
    alternates: { types: { "application/rss+xml": "/blog/rss.xml" } },
  };
}

export default async function BlogPage(props: PageProps) {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  // A plain website plan has no blog, and a hidden Blog page hides it (lib/blog/blogRoute.ts).
  if (!(await blogIsOpen(access))) notFound();
  const catalog = await getStorefrontCatalog(subdomain);
  if (!catalog) notFound();
  const page = Number((await props.searchParams).page) || 1;
  const [result, categories] = await Promise.all([
    loadPostsPage(access.client, access.store.id, { page }),
    loadUsedCategories(access.client, access.store.id),
  ]);
  // A shop with no posts keeps its old "not found" here; a website shows the empty message.
  if (!result.total && !access.isSiteMode) notFound();
  // An address past the last page is not a page.
  if (result.page > result.totalPages) notFound();

  const ListView = THEME_BLOG_VIEWS[catalog.config.themeConfig?.theme_code || "core"]?.List ?? BlogListView;

  return (
    <PortfolioShell access={access} catalog={catalog} projects={await loadProjects(access.client, access.store.id)}>
      <PageViewSlot view="journal" data={{ posts: result.posts, categories, activeCategory: null, page: result.page, totalPages: result.totalPages }}>
        <ListView
          posts={result.posts}
          categories={categories}
          activeCategory={null}
          page={result.page}
          totalPages={result.totalPages}
        />
      </PageViewSlot>
    </PortfolioShell>
  );
}
