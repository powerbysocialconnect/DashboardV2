import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { ContentProvider } from "@/themes/painter/usePainter";
import { defaultContent, resolveContent } from "@/themes/painter/content";
import HomePage from "@/themes/painter/HomePage";
import AboutPage from "@/themes/painter/AboutPage";
import ServicesPage from "@/themes/painter/ServicesPage";
import WorkPage from "@/themes/painter/WorkPage";
import ProjectPage from "@/themes/painter/ProjectPage";
import ContactPage from "@/themes/painter/ContactPage";
import Footer from "@/themes/painter/Footer";

function renderPainterPage(element: React.ReactElement, opts: { isPreview?: boolean; sections?: unknown[] } = {}) {
  const isPreview = opts.isPreview ?? true;
  const store = {
    id: isPreview ? "fixture-painter" : "live-painter",
    name: "Yorkshire Brushwork",
    contact_email: "hello@yorkshirebrush.example",
    current_plan_name: "Website + Blog",
    logo_url: null,
    social_links: {},
  };
  const content = resolveContent(opts.sections, { isPreview, store });
  return renderToStaticMarkup(
    React.createElement(
      ThemeFrame,
      {
        themeCode: "painter",
        store,
        sections: [content.announcement_bar],
        isPreview,
        isSiteMode: true,
        headerPages: [],
        footerPages: [],
        products: [],
        categories: [],
        projects: [],
        posts: [],
      },
      React.createElement(ContentProvider, { value: content }, element)
    )
  );
}

describe("Painter theme pages", () => {
  it("renders all 6 Painter pages and footer without throwing", () => {
    const home = renderPainterPage(React.createElement(HomePage));
    assert.match(home, /Make room/);
    assert.match(home, /Good work starts with good preparation/);
    assert.match(home, /A finish that holds up close/);
    assert.match(home, /Recent projects/);
    assert.match(home, /How we work/);
    assert.match(home, /Customer reviews/);
    assert.match(home, /Frequently asked questions/);
    assert.match(home, /Areas covered/);
    assert.match(home, /Planning a room\?/);

    const about = renderPainterPage(React.createElement(AboutPage));
    assert.match(about, /Alder &amp; Ochre Decorating|Alder & Ochre Decorating/);

    const services = renderPainterPage(React.createElement(ServicesPage));
    assert.match(services, /id="interior"/);
    assert.match(services, /id="exterior"/);
    assert.match(services, /id="wallpapering"/);

    const work = renderPainterPage(React.createElement(WorkPage));
    assert.match(work, /Before and after/);
    assert.match(work, /Explore projects/);

    const project = renderPainterPage(React.createElement(ProjectPage, { slug: "hallway-details" }));
    assert.match(project, /A hallway with its details back/);

    const contact = renderPainterPage(React.createElement(ContactPage));
    assert.match(contact, /Get a quote/);

    const footer = renderPainterPage(React.createElement(Footer));
    assert.match(footer, /01632 960 146/);
  });

  it("hides only the hero when hero.enabled is false and hides claim/demo sections on live sites", () => {
    const base = defaultContent();
    const homeHiddenHero = renderPainterPage(React.createElement(HomePage), {
      isPreview: true,
      sections: [{ ...base.hero, enabled: false }],
    });
    assert.doesNotMatch(homeHiddenHero, /Make room/);
    assert.match(homeHiddenHero, /Good work starts with good preparation/);

    const liveHome = renderPainterPage(React.createElement(HomePage), { isPreview: false });
    assert.doesNotMatch(liveHome, /12 years/);
    assert.doesNotMatch(liveHome, /CLARA M\./);
    assert.doesNotMatch(liveHome, /An olive sitting room/);

    const liveFooter = renderPainterPage(React.createElement(Footer), { isPreview: false });
    assert.match(liveFooter, /Yorkshire Brushwork/);
    assert.match(liveFooter, /hello@yorkshirebrush\.example/);
    assert.doesNotMatch(liveFooter, /Alder &amp; Ochre|Alder & Ochre/);
    assert.doesNotMatch(liveFooter, /01632 960 146/);
    assert.doesNotMatch(liveFooter, /alder-ochre\.example/);
    assert.doesNotMatch(liveFooter, /Alderwick/);

    const liveAbout = renderPainterPage(React.createElement(AboutPage), { isPreview: false });
    assert.match(liveAbout, /Yorkshire Brushwork/);
    assert.doesNotMatch(liveAbout, /Alder &amp; Ochre|Alder & Ochre/);
  });
});
