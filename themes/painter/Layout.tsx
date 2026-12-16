"use client";

import React, { useMemo, useState } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { resolveContent } from "./content";
import Header from "./Header";
import Footer from "./Footer";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import HomePage from "./HomePage";
import ProjectPage from "./ProjectPage";
import ServicesPage from "./ServicesPage";
import WorkPage from "./WorkPage";
import { Mark } from "./parts";
import { ContentProvider, usePainter, type PageKey } from "./usePainter";
import "./theme.css";

const PAGES: PageKey[] = ["about", "services", "work", "project", "contact"];

function Site({ children, homeOrder }: { children?: React.ReactNode; homeOrder?: unknown[] }) {
  const params = useParams<{ slug?: string; project?: string }>();
  const search = useSearchParams();
  const pathname = usePathname() ?? "";
  const { isPreview, isEntry, hasPage } = usePainter();
  const [menuOpen, setMenuOpen] = useState(false);

  const onBlog = /(^|\/)blog(\/|$)/.test(pathname);
  const workRoute = !params?.slug && !params?.project && /\/work\/?$/.test(pathname);
  const asked = (isPreview ? search?.get("pf") : params?.project ? "project" : workRoute ? "work" : onBlog ? undefined : params?.slug) as
    | PageKey
    | undefined;
  const known = asked && PAGES.includes(asked) ? asked : null;
  const offered = known === "project" ? (Boolean(isPreview) ? !isEntry : Boolean(children)) : known !== null && (!isEntry || hasPage(known));
  const page: PageKey | "other" = known && offered ? known : children ? "other" : "home";

  return (
    <div className={`ao-page pg-${page} ${menuOpen ? "menu-is-open" : ""}`}>
      <Mark id="header">
        <Header page={page} open={menuOpen} setOpen={setMenuOpen} />
      </Mark>
      <main className="ao-main">
        {page === "home" ? <HomePage order={homeOrder} /> : null}
        {page === "about" ? <AboutPage /> : null}
        {page === "services" ? <ServicesPage /> : null}
        {page === "work" ? <WorkPage /> : null}
        {page === "project" ? children ?? <ProjectPage slug={params?.project ?? search?.get("project") ?? undefined} /> : null}
        {page === "contact" ? <ContactPage /> : null}
        {page === "other" ? children : null}
      </main>
      <Mark id="footer">
        <Footer />
      </Mark>
    </div>
  );
}

export default function PainterThemeLayout(props: ThemeLayoutProps) {
  const content = useMemo(
    () => resolveContent(props.sections, { isPreview: Boolean(props.isPreview), store: props.store ?? {} }),
    [props.sections, props.isPreview, props.store]
  );
  const frameSections = useMemo(() => [content.announcement_bar], [content]);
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
