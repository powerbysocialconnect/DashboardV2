import { Metadata } from "next";
import { notFound } from "next/navigation";
import StorePageRoute, { generateMetadata as ownerPageMetadata } from "../[slug]/page";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { THEME_PORTFOLIO_VIEWS } from "@/components/portfolio/themeViews";
import WorkView from "@/components/portfolio/WorkView";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { loadProjects, projectCategories } from "@/lib/portfolio/loadProjects";
import { DEFAULT_UI_STRINGS } from "@/lib/themes/uiStrings";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";

interface PageProps {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ preview?: string }>;
}

/** An owner page that already uses the /work address keeps it. */
async function ownerWorkPage(subdomain: string, preview: boolean) {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return false;
  let query = access.client.from("store_pages").select("id").eq("store_id", access.store.id).eq("slug", "work");
  if (!(preview && (await access.isAdmin()))) query = query.eq("is_published", true);
  const { data } = await query.maybeSingle();
  return Boolean(data);
}

const asOwnerPage = (props: PageProps, subdomain: string) => ({
  params: Promise.resolve({ subdomain, slug: "work" }),
  searchParams: props.searchParams,
});

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const preview = (await props.searchParams).preview === "true";
  if (await ownerWorkPage(subdomain, preview)) return ownerPageMetadata(asOwnerPage(props, subdomain));
  return { title: `${DEFAULT_UI_STRINGS.work} | ${access.store.name}` };
}

export default async function WorkPage(props: PageProps) {
  const { subdomain } = await props.params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  const preview = (await props.searchParams).preview === "true";
  if (await ownerWorkPage(subdomain, preview)) return StorePageRoute(asOwnerPage(props, subdomain));

  const catalog = await getStorefrontCatalog(subdomain);
  if (!catalog) notFound();
  const projects = await loadProjects(access.client, access.store.id);
  // Online shops without projects keep their old "not found" here.
  if (!projects.length && !access.isSiteMode) notFound();

  const View =
    THEME_PORTFOLIO_VIEWS[catalog.config.themeConfig?.theme_code || "core"]?.Work ?? WorkView;
  return (
    <PortfolioShell access={access} catalog={catalog} projects={projects}>
      <View
        projects={projects}
        categories={projectCategories(projects)}
        linked={projectPagesAllowed(access.store.current_plan_name, access.isSiteMode)}
      />
    </PortfolioShell>
  );
}
