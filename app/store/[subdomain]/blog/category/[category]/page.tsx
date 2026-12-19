import { Metadata } from "next";
import { notFound } from "next/navigation";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import BlogListView from "@/components/blog/BlogListView";
import { THEME_BLOG_VIEWS } from "@/components/blog/themeViews";
import { loadBlogCategories, loadPostsPage, loadUsedCategories } from "@/lib/blog/loadPosts";
import { loadProjects } from "@/lib/portfolio/loadProjects";
import { DEFAULT_UI_STRINGS } from "@/lib/themes/uiStrings";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string; category: string }>;
  searchParams: Promise<{ page?: string }>;
}

async function findCategory(subdomain: string, slug: string) {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  const category = (await loadBlogCategories(access.client, access.store.id)).find((c) => c.slug === slug);
  return category ? { access, category } : null;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain, category: slug } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const found = await findCategory(subdomain, slug);
  if (!found) return storefrontNoIndex;
  return { title: `${found.category.name} | ${DEFAULT_UI_STRINGS.blog} | ${access.store.name}` };
}

export default async function BlogCategoryPage(props: PageProps) {
  const { subdomain, category: slug } = await props.params;
  const found = await findCategory(subdomain, slug);
  if (!found) notFound();
  const { access, category } = found;
  if (!(await blogIsOpen(access))) notFound();
  const catalog = await getStorefrontCatalog(subdomain);
  if (!catalog || !access.client) notFound();
  const page = Number((await props.searchParams).page) || 1;
  const [result, categories] = await Promise.all([
    loadPostsPage(access.client, access.store.id, { page, categoryId: category.id }),
    loadUsedCategories(access.client, access.store.id),
  ]);
  if (!result.total || result.page > result.totalPages) notFound();

  const ListView = THEME_BLOG_VIEWS[catalog.config.themeConfig?.theme_code || "core"]?.List ?? BlogListView;

  return (
    <PortfolioShell access={access} catalog={catalog} projects={await loadProjects(access.client, access.store.id)}>
      <PageViewSlot view="journal" data={{ posts: result.posts, categories, activeCategory: category.slug, page: result.page, totalPages: result.totalPages }}>
        <ListView
          posts={result.posts}
          categories={categories}
          activeCategory={category.slug}
          page={result.page}
          totalPages={result.totalPages}
        />
      </PageViewSlot>
    </PortfolioShell>
  );
}
