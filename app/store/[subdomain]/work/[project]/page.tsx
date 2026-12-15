import { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import ProjectView from "@/components/portfolio/ProjectView";
import { THEME_PORTFOLIO_VIEWS } from "@/components/portfolio/themeViews";
import { loadProject, loadProjects } from "@/lib/portfolio/loadProjects";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { pageIsVisible } from "@/lib/stores/pageVisibility";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string; project: string }>;
  searchParams?: Promise<{ preview?: string }>;
}

async function workPageVisible(
  access: NonNullable<Awaited<ReturnType<typeof getStorefrontRequest>>>,
  searchParams: PageProps["searchParams"]
) {
  if (!access.client) return false;
  const { data: workPage } = await access.client
    .from("store_pages")
    .select("is_published")
    .eq("store_id", access.store.id)
    .eq("slug", "work")
    .maybeSingle();
  const isPreview = (await searchParams)?.preview === "true" && (await access.isAdmin());
  return pageIsVisible(workPage, isPreview);
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain, project: slug } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  if (!(await workPageVisible(access, props.searchParams))) return storefrontNoIndex;
  if (!projectPagesAllowed(access.store.current_plan_name, access.isSiteMode)) return storefrontNoIndex;
  const found = await loadProject(access.client, access.store.id, slug);
  if (!found) return storefrontNoIndex;
  const { project } = found;
  const title = `${project.title} | ${access.store.name}`;
  const description = project.subtitle || undefined;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: project.coverUrl ? [project.coverUrl] : undefined,
    },
  };
}

export default async function ProjectPage(props: PageProps) {
  const { subdomain, project: slug } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (!(await workPageVisible(access, props.searchParams))) notFound();
  if (!projectPagesAllowed(access.store.current_plan_name, access.isSiteMode)) {
    // Entry has no project pages: an old or shared link goes to the Work page, where the pictures are.
    const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
    redirect(`${onStoreHost ? "" : `/store/${subdomain}`}/work`);
  }
  const catalog = await getStorefrontCatalog(subdomain);
  if (!catalog) notFound();
  const found = await loadProject(access.client, access.store.id, slug);
  if (!found) notFound();

  const View =
    THEME_PORTFOLIO_VIEWS[catalog.config.themeConfig?.theme_code || "core"]?.Project ?? ProjectView;
  return (
    <PortfolioShell
      access={access}
      catalog={catalog}
      projects={await loadProjects(access.client, access.store.id)}
    >
      <View project={found.project} next={found.next} />
    </PortfolioShell>
  );
}
