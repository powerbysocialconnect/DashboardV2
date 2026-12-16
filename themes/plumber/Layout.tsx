"use client";

import React, { useMemo, useState } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { Phone } from "lucide-react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { resolveContent } from "./content";
import Header from "./Header";
import Footer from "./Footer";
import HomePage from "./HomePage";
import ServicesPage from "./ServicesPage";
import ServiceDetailPage from "./ServiceDetailPage";
import WorkPage from "./WorkPage";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import BlogPage from "./BlogPage";
import BlogPostPage from "./BlogPostPage";
import { Mark } from "./parts";
import { ContentProvider, usePlumber, type PageKey } from "./usePlumber";
import "./theme.css";

function StickyPhoneCall() {
  const { content } = usePlumber();
  const hero = content.hero ?? {};
  const callLabel = String(hero.callLabel ?? "").trim();
  const callDigits = String(hero.callPhone ?? "").replace(/[^+\d]/g, "");
  if (!callLabel || !callDigits) return null;

  return (
    <div className="bp-sticky-call">
      <a className="bp-sticky-call-btn" href={`tel:${callDigits}`}>
        <span>{callLabel}</span>
        <Phone size={16} aria-hidden />
      </a>
    </div>
  );
}

const APPROVED_PAGES = ["services", "work", "about", "contact", "blog", "blog-post"] as const;

function Site({ children, homeOrder }: { children?: React.ReactNode; homeOrder?: unknown[] }) {
  const params = useParams<{ slug?: string }>();
  const search = useSearchParams();
  const pathname = usePathname() ?? "";
  const { isPreview, isEntry, hasPage } = usePlumber();
  const [menuOpen, setMenuOpen] = useState(false);

  const isBlogRoute = /\/blog(\/|$)/.test(pathname);
  const isProjectRoute = /\/work\/[^/]+/.test(pathname);
  const workRoute = !params?.slug && /\/work\/?$/.test(pathname);
  const rawAsked = isPreview
    ? search?.get("pf")
    : isBlogRoute || isProjectRoute
      ? undefined
      : workRoute
        ? "work"
        : params?.slug;
  const serviceParam = search?.get("service")?.trim() || (rawAsked === "service-detail" ? "repairs" : "");
  const quoteSentParam = isPreview && (rawAsked === "quote-success" || search?.get("quote") === "sent");
  const asked = (rawAsked === "service-detail" ? "services" : rawAsked === "quote-success" ? "contact" : rawAsked) as
    | (typeof APPROVED_PAGES)[number]
    | undefined;
  const known = asked && APPROVED_PAGES.includes(asked) ? asked : null;
  const offered = known !== null && (!isEntry || hasPage(known === "blog-post" ? "blog" : known));
  const page: PageKey | "other" = known && offered ? known : children ? "other" : "home";

  return (
    <div className={`bp-page pg-${page} ${menuOpen ? "menu-is-open" : ""}`}>
      <Mark id="header">
        <Header page={page} open={menuOpen} setOpen={setMenuOpen} />
      </Mark>
      <main className="bp-main">
        {page === "home" ? <HomePage order={homeOrder} /> : null}
        {page === "services" ? (
          serviceParam ? <ServiceDetailPage serviceSlug={serviceParam} /> : <ServicesPage />
        ) : null}
        {page === "work" ? <WorkPage /> : null}
        {page === "about" ? <AboutPage /> : null}
        {page === "contact" ? <ContactPage initialSent={Boolean(quoteSentParam)} /> : null}
        {page === "blog" ? <BlogPage /> : null}
        {page === "blog-post" ? <BlogPostPage /> : null}
        {page === "other" ? children : null}
      </main>
      <Footer />
      <StickyPhoneCall />
    </div>
  );
}

export default function PlumberThemeLayout(props: ThemeLayoutProps) {
  const content = useMemo(
    () => resolveContent(props.sections, { isPreview: Boolean(props.isPreview), store: props.store ?? {} }),
    [props.sections, props.isPreview, props.store]
  );
  const frameSections = useMemo(
    () => (content.announcement_bar ? [content.announcement_bar] : []),
    [content.announcement_bar]
  );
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
