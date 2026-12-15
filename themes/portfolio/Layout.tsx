"use client";

import React, { useMemo, useState } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { resolveContent } from "./content";
import Footer from "./Footer";
import Header from "./Header";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import HomePage from "./HomePage";
import ProjectPage from "./ProjectPage";
import ServicesPage from "./ServicesPage";
import WorkPage from "./WorkPage";
import { Mark } from "./parts";
import { ContentProvider, usePortfolio, type PageKey } from "./usePortfolio";
import "./theme.css";

const PAGES: PageKey[] = ["about", "services", "work", "project", "contact"];
/** Weights the design uses beyond the frame's 400 to 700. */
const DESIGN_FONTS: Record<string, string> = {
  "Bricolage Grotesque": "Bricolage+Grotesque:opsz,wght@12..96,200..800",
  Manrope: "Manrope:wght@200..800",
};

/** A near-black accent (the Mono preset) needs a light arrow dot on dark buttons. */
function isDeep(colour: string) {
  const match = /^#?([0-9a-f]{6})$/i.exec(colour.trim());
  if (!match) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 50;
}

function Site({ children, homeOrder }: { children?: React.ReactNode; homeOrder?: unknown[] }) {
  const params = useParams<{ slug?: string; project?: string }>();
  const search = useSearchParams();
  const pathname = usePathname() ?? "";
  const { isPreview, isEntry, hasPage } = usePortfolio();
  const { tokens } = useStorefront();
  const [menuOpen, setMenuOpen] = useState(false);
  const fonts = [tokens.headingFont, tokens.bodyFont].filter((f, i, all) => DESIGN_FONTS[f] && all.indexOf(f) === i);

  // Theme pages are the store's own "about", "services", "work" and "contact" pages.
  // The preview has no real pages, so it picks one with ?pf=<page>.
  // /work with no owner page of its own has no slug, so its address says which page it is.
  const workRoute = !params?.slug && !params?.project && /\/work\/?$/.test(pathname);
  const asked = (isPreview ? search?.get("pf") : params?.project ? "project" : workRoute ? "work" : params?.slug) as
    | PageKey
    | undefined;
  const known = asked && PAGES.includes(asked) ? asked : null;
  // A plan's missing pages fall back to the page's own content.
  const offered = known === "project" ? (Boolean(isPreview) ? !isEntry : Boolean(children)) : known !== null && (!isEntry || hasPage(known));
  const page: PageKey | "other" = known && offered ? known : children ? "other" : "home";

  return (
    <div className={`pf pg-${page} ${isDeep(tokens.accent) ? "pf-deep" : ""} ${menuOpen ? "menu-is-open" : ""}`}>
      {fonts.length > 0 ? (
        <link
          rel="stylesheet"
          href={`https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${DESIGN_FONTS[f]}`).join("&")}&display=swap`}
          precedence="default"
        />
      ) : null}
      <div className="page">
        <Mark id="header">
          <Header page={page} open={menuOpen} setOpen={setMenuOpen} />
        </Mark>
        <div className="pf-main">
          {page === "home" ? <HomePage order={homeOrder} /> : null}
          {page === "about" ? <AboutPage /> : null}
          {page === "services" ? <ServicesPage /> : null}
          {page === "work" ? <WorkPage /> : null}
          {page === "project" ? children ?? <ProjectPage slug={params?.project ?? search?.get("project") ?? undefined} /> : null}
          {page === "contact" ? <ContactPage /> : null}
          {page === "other" ? children : null}
        </div>
        <Mark id="footer">
          <Footer />
        </Mark>
      </div>
    </div>
  );
}

export default function PortfolioThemeLayout(props: ThemeLayoutProps) {
  const content = useMemo(
    () => resolveContent(props.sections, { isPreview: Boolean(props.isPreview), store: props.store ?? {} }),
    [props.sections, props.isPreview, props.store]
  );
  // The frame only draws the announcement bar; the theme draws everything else.
  const frameSections = useMemo(() => [content.announcement_bar], [content]);
  // The sections arrive in the owner's saved order (published and editor preview alike).
  const homeOrder = useMemo(
    () => (Array.isArray(props.sections) ? props.sections.map((s) => (s && typeof s === "object" ? s.id : undefined)) : []),
    [props.sections]
  );

  return (
    <ThemeFrame {...props} sections={frameSections}>
      <ContentProvider value={content}>
        <Site homeOrder={homeOrder}>{props.children}</Site>
      </ContentProvider>
    </ThemeFrame>
  );
}
