"use client";

import React, { useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { resolveContent } from "./content";
import Footer from "./Footer";
import Header from "./Header";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import HomePage from "./HomePage";
import MenuPage from "./MenuPage";
import VisitPage from "./VisitPage";
import { Mark } from "./parts";
import { ContentProvider, useFold, type PageKey } from "./useFold";
import "./theme.css";

const PAGES: PageKey[] = ["menu", "about", "visit", "contact"];

function Site({ children, homeOrder }: { children?: React.ReactNode; homeOrder?: unknown[] }) {
  const params = useParams<{ slug?: string }>();
  const search = useSearchParams();
  const { isPreview, isEntry, hasPage } = useFold();
  const [menuOpen, setMenuOpen] = useState(false);

  const asked = (isPreview ? search?.get("pf") : params?.slug) as PageKey | undefined;
  const known = asked && PAGES.includes(asked) ? asked : null;
  const offered = known !== null && (!isEntry || hasPage(known));
  const page: PageKey | "other" = known && offered ? known : children ? "other" : "home";

  return (
    <div className={`fold-root pg-${page} ${menuOpen ? "menu-is-open" : ""}`} data-pc-theme="fold">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500&family=Libre+Baskerville:wght@400&display=swap"
        precedence="default"
      />
      <Mark id="header">
        <Header page={page} open={menuOpen} setOpen={setMenuOpen} />
      </Mark>
      <main className="fold-main">
        {page === "home" ? <HomePage order={homeOrder} /> : null}
        {page === "menu" ? <MenuPage /> : null}
        {page === "about" ? <AboutPage /> : null}
        {page === "visit" ? <VisitPage /> : null}
        {page === "contact" ? <ContactPage /> : null}
        {page === "other" ? children : null}
      </main>
      <Mark id="footer">
        <Footer />
      </Mark>
    </div>
  );
}

export default function FoldThemeLayout(props: ThemeLayoutProps) {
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
