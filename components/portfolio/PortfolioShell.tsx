import type { ReactNode } from "react";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import type { getStorefrontCatalog, getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import type { ProjectSummary } from "@/lib/portfolio/loadProjects";

type Access = NonNullable<Awaited<ReturnType<typeof getStorefrontRequest>>>;
type Catalog = NonNullable<Awaited<ReturnType<typeof getStorefrontCatalog>>>;

/** The store's theme chrome (header, footer, colours) around a portfolio view. */
export function PortfolioShell({
  access,
  catalog,
  projects,
  children,
}: {
  access: Access;
  catalog: Catalog;
  projects: ProjectSummary[];
  children: ReactNode;
}) {
  const { config, products, headerPages, footerPages } = catalog;
  return (
    <ThemeShell
      themeCode={config.themeConfig?.theme_code || "core"}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={{ ...config.store, current_plan_name: access.store.current_plan_name, isSiteMode: access.isSiteMode, currency: config.store.currency || "GBP" }}
      products={access.isSiteMode ? [] : products}
      headerPages={headerPages}
      footerPages={footerPages}
      isSiteMode={access.isSiteMode}
      projects={projects}
    >
      {children}
    </ThemeShell>
  );
}
