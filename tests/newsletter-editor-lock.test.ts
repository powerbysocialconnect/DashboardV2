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

test("locked plan: notice shows, fields are inside a disabled fieldset", () => {
  const html = render(true);
  assert.match(html, /Included with Pro and Custom\./);
  assert.match(html, /href="\/dashboard\/billing"/);
  assert.match(html, /<fieldset disabled=""/);
  assert.doesNotMatch(html, /add-on|buy|purchase/i);
});

test("unlocked plan: no notice and no disabled fieldset", () => {
  const html = render(false);
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
  assert.doesNotMatch(html, /<fieldset disabled/);
});

test("no provider (admin and other editors): unlocked by default", () => {
  const html = render(undefined);
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
});

test("editor lock decision: unknown or missing plan is locked", () => {
  assert.equal(isNewsletterAllowed({ planName: "pro-store", hasAddon: false }), true);
  assert.equal(isNewsletterAllowed({ planName: "starter", hasAddon: false }), false);
  assert.equal(isNewsletterAllowed({ planName: null, hasAddon: false }), false);
});

test("non-newsletter sections are never locked", () => {
  const other = { ...section, type: "footer" } as any;
  const html = renderToStaticMarkup(
    createElement(
      NewsletterPlanProvider,
      { locked: true },
      createElement(NewsletterAwareSectionFieldGroup, { section: other, values: {}, onChange: () => {} } as any)
    )
  );
  assert.doesNotMatch(html, /Included with Pro and Custom\./);
});
