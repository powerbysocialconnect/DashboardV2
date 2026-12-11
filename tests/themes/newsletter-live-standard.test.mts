import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveNewsletterFormConfig } from "../../lib/themes/newsletterTarget.ts";
import { createNewsletterSection } from "../../lib/themes/sectionBuilders.ts";
import { getSectionSchema, validateSectionOverrides } from "../../lib/themes/sectionSchemas.ts";

const newsletterComponent = readFileSync(
  resolve(process.cwd(), "components/themes/sections/newsletter/index.tsx"),
  "utf8"
);

test("live newsletters stay hidden until a valid external signup URL is configured", () => {
  assert.deepEqual(resolveNewsletterFormConfig({}, false), {
    visible: false,
    action: undefined,
    fieldName: "email",
  });
  assert.equal(resolveNewsletterFormConfig({ newsletterAction: "/signup" }, false).visible, false);
  assert.equal(resolveNewsletterFormConfig({ newsletterAction: "javascript:alert(1)" }, false).visible, false);
  assert.equal(resolveNewsletterFormConfig({ newsletterAction: "http://signup.example.test/subscribe" }, false).visible, false);
});

test("newsletter preview is visible but never submits to a configured endpoint", () => {
  assert.deepEqual(
    resolveNewsletterFormConfig({ newsletterAction: "https://signup.example.test/subscribe" }, true),
    { visible: true, action: undefined, fieldName: "email" }
  );
  assert.match(newsletterComponent, /Preview only: sign-ups are not sent\./);
  assert.match(newsletterComponent, /if \(isPreview\) event\.preventDefault\(\)/);
});

test("live newsletter posts the configured email field to the merchant endpoint", () => {
  assert.deepEqual(
    resolveNewsletterFormConfig({
      newsletterAction: " https://signup.example.test/subscribe ",
      newsletterFieldName: "EMAIL",
    }, false),
    { visible: true, action: "https://signup.example.test/subscribe", fieldName: "EMAIL" }
  );
  assert.equal((newsletterComponent.match(/method="post"/g) ?? []).length, 2);
  assert.equal((newsletterComponent.match(/action={form\.action}/g) ?? []).length, 2);
  assert.equal((newsletterComponent.match(/name={form\.fieldName}/g) ?? []).length, 2);
  assert.equal((newsletterComponent.match(/target={form\.action \? "_blank" : undefined}/g) ?? []).length, 2);
  assert.equal((newsletterComponent.match(/rel={form\.action \? "noopener" : undefined}/g) ?? []).length, 2);
  assert.doesNotMatch(newsletterComponent, /setSubmitted|submitted \?/);
});

test("newsletter editor schema has the action URL and field name, and saves a valid https value", () => {
  const schema = getSectionSchema("newsletter");
  assert.ok(schema, "newsletter schema is registered");
  const action = schema.fields.find((field) => field.id === "newsletterAction");
  const fieldName = schema.fields.find((field) => field.id === "newsletterFieldName");
  assert.equal(action?.type, "url");
  assert.equal(fieldName?.default, "email");
  assert.deepEqual(
    validateSectionOverrides(schema, { newsletterAction: "https://signup.example.test/subscribe", newsletterFieldName: "EMAIL" }),
    {}
  );
});

test("newsletter editor exposes a hinted action URL and endpoint field name", () => {
  const fields = createNewsletterSection().fields;
  assert.deepEqual(fields.find((field) => field.key === "newsletterAction"), {
    key: "newsletterAction",
    label: "Newsletter Form Action URL",
    type: "url",
    placeholder: "https://...",
    helpText: "POST endpoint for your email marketing form. Required for the newsletter to appear on live stores.",
  });
  assert.equal(fields.find((field) => field.key === "newsletterFieldName")?.defaultValue, "email");
});
