import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { ContentProvider } from "@/themes/plumber/usePlumber";
import { resolveContent } from "@/themes/plumber/content";
import HomePage from "@/themes/plumber/HomePage";

function renderPlumberHome(opts: { isPreview: boolean; planName: string }) {
  const store = {
    id: opts.isPreview ? "fixture-plumber" : "live-plumber",
    name: "Bracken Pipe & Heat",
    contact_email: "hello@brackenpipe.example",
    current_plan_name: opts.planName,
    logo_url: null,
    social_links: {},
  };
  const content = resolveContent(undefined, { isPreview: opts.isPreview, store });
  return renderToStaticMarkup(
    React.createElement(
      ThemeFrame,
      {
        themeCode: "plumber",
        store,
        sections: [content.header],
        isPreview: opts.isPreview,
        isSiteMode: true,
        headerPages: [],
        footerPages: [],
        products: [],
        categories: [],
        projects: [],
        posts: [],
      },
      React.createElement(ContentProvider, { value: content }, React.createElement(HomePage))
    )
  );
}

describe("Plumber home unlinked badges and project cards", () => {
  it("renders no href=\"#\" on an Entry Website when Services and Work are unavailable", () => {
    const html = renderPlumberHome({ isPreview: false, planName: "Entry Website" });
    assert.doesNotMatch(html, /href="#"/);
    assert.match(html, /<div class="bp-service-badge bp-service-badge--static">/);
    assert.match(html, /<div class="bp-project-card bp-project-card--static">/);
    assert.doesNotMatch(html, /bp-project-arrow/);
  });

  it("renders no href=\"#\" in showcase preview either", () => {
    const html = renderPlumberHome({ isPreview: true, planName: "Website + Blog" });
    assert.doesNotMatch(html, /href="#"/);
    assert.match(html, /<a class="bp-service-badge" href="/);
    assert.match(html, /<div class="bp-project-card bp-project-card--static">/);
  });
});
