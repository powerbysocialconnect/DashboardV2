import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createNewsletterSection } from "../lib/themes/sectionBuilders";
import { isNewsletterAllowed } from "../lib/themes/newsletterPlanLock";
import {
  NewsletterPlanProvider,
  NewsletterAwareSectionFieldGroup,
} from "../components/theme-editor/NewsletterPlanContext";

const section = createNewsletterSection({ defaultHeading: "Join" });

function render(locked: boolean | undefined) {
  const group = createElement(NewsletterAwareSectionFieldGroup, {
    section,
    values: {},
    onChange: () => {},
  } as any);
  const tree = locked === undefined ? group : createElement(NewsletterPlanProvider, { locked }, group);
  return renderToStaticMarkup(tree);
}

test("editor: newsletter section is unlocked on all plans", () => {
  const html = render(false);
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
  assert.doesNotMatch(html, /<fieldset disabled/);
});

test("editor: no provider is unlocked by default", () => {
  const html = render(undefined);
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
});

test("editor lock decision: all plans allow newsletter", () => {
  assert.equal(isNewsletterAllowed({ planName: "pro-store", hasAddon: false }), true);
  assert.equal(isNewsletterAllowed({ planName: "starter", hasAddon: false }), true);
  assert.equal(isNewsletterAllowed({ planName: null, hasAddon: false }), true);
});

test("non-newsletter sections are never locked", () => {
  const other = { ...section, type: "footer" } as any;
  const html = renderToStaticMarkup(
    createElement(
      NewsletterPlanProvider,
      { locked: false },
      createElement(NewsletterAwareSectionFieldGroup, { section: other, values: {}, onChange: () => {} } as any)
    )
  );
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
});
