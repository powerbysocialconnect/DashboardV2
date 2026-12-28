import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NEWSLETTER_CLOSED_TEXT, resolveNewsletterFormConfig } from "../../lib/themes/newsletterTarget.ts";
import { createNewsletterSection } from "../../lib/themes/sectionBuilders.ts";
import { getSectionSchema, validateSectionOverrides } from "../../lib/themes/sectionSchemas.ts";

const newsletterComponent = readFileSync(
  resolve(process.cwd(), "components/themes/sections/newsletter/index.tsx"),
  "utf8"
);

test("live newsletters without an external URL still accept sign-ups into PixeoCommerce", () => {
  assert.deepEqual(resolveNewsletterFormConfig({}, false), {
    visible: true,
    closed: false,
    action: undefined,
    fieldName: "email",
  });
  for (const bad of ["/signup", "javascript:alert(1)", "http://signup.example.test/subscribe"]) {
    const form = resolveNewsletterFormConfig({ newsletterAction: bad }, false);
    assert.equal(form.visible, true, bad);
    assert.equal(form.closed, false, bad);
    assert.equal(form.action, undefined, bad);
  }
  assert.equal(NEWSLETTER_CLOSED_TEXT, "Sign-ups are closed right now.");
});

test("newsletter status notes use the section's full text colour (no fading, no fixed colours)", () => {
  const notes = newsletterComponent.split("\n").filter((l) => l.includes('role="status"'));
  assert.equal(notes.length, 3);
  for (const line of notes) {
    assert.doesNotMatch(line, /opacity-|text-\[#|text-(gray|zinc|neutral|slate|stone)-/, line);
  }
});

test("newsletter preview is visible and never submits to an external endpoint", () => {
  assert.deepEqual(
    resolveNewsletterFormConfig({ newsletterAction: "https://signup.example.test/subscribe" }, true),
    { visible: true, closed: false, action: undefined, fieldName: "email" }
  );
  assert.match(newsletterComponent, /Preview only: sign-ups are not saved\./);
  assert.doesNotMatch(newsletterComponent, /target=/);
});

test("live newsletter uses the shared useNewsletterSignup hook without opening a new tab", () => {
  assert.match(newsletterComponent, /useNewsletterSignup/);
  assert.match(newsletterComponent, /honeypotProps/);
  assert.match(newsletterComponent, /consentText/);
  assert.doesNotMatch(newsletterComponent, /target="_blank"|target=\{/);
});

test("newsletter editor schema has consentText, optional action URL and field name", () => {
  const schema = getSectionSchema("newsletter");
  assert.ok(schema, "newsletter schema is registered");
  const consent = schema.fields.find((field) => field.id === "consentText");
  const action = schema.fields.find((field) => field.id === "newsletterAction");
  const fieldName = schema.fields.find((field) => field.id === "newsletterFieldName");
  assert.equal(consent?.type, "text");
  assert.equal(action?.type, "url");
  assert.equal(fieldName?.default, "email");
  assert.deepEqual(
    validateSectionOverrides(schema, { newsletterAction: "https://signup.example.test/subscribe", newsletterFieldName: "EMAIL" }),
    {}
  );
});

test("newsletter editor exposes consentText, optional action URL, and endpoint field name", () => {
  const fields = createNewsletterSection().fields;
  assert.ok(fields.find((field) => field.key === "consentText"));
  assert.ok(fields.find((field) => field.key === "newsletterAction")?.helpText?.includes("Optional."));
  assert.equal(fields.find((field) => field.key === "newsletterFieldName")?.defaultValue, "email");
});
