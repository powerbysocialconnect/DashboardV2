"use client";

import React, { useMemo, useState } from "react";
import { Phone } from "lucide-react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { resolveContent } from "./content";
import Header from "./Header";
import Footer from "./Footer";
import HomePage from "./HomePage";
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

function Site({ children, homeOrder }: { children?: React.ReactNode; homeOrder?: unknown[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const page: PageKey | "other" = children ? "other" : "home";

  return (
    <div className={`bp-page pg-${page} ${menuOpen ? "menu-is-open" : ""}`}>
      <Mark id="header">
        <Header page={page} open={menuOpen} setOpen={setMenuOpen} />
      </Mark>
      <main className="bp-main">{children ?? <HomePage order={homeOrder} />}</main>
      <Mark id="footer">
        <Footer />
      </Mark>
      <StickyPhoneCall />
    </div>
  );
}

export default function PlumberThemeLayout(props: ThemeLayoutProps) {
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
