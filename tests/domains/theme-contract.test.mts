import test from "node:test";
import assert from "node:assert/strict";
import {
  validateThemeContract,
  type ThemeContractInput,
} from "../../lib/themes/contract.ts";

const heroBranding = { recommendedSize: "1920 x 800 px", aspectRatio: "2.4:1" };

function theme(overrides: Partial<ThemeContractInput> = {}): ThemeContractInput {
  return {
    code: "demo",
    sections: [
      {
        id: "hero",
        type: "hero",
        fields: [{ key: "heading", type: "text" }],
        source: "const heading = settings.heading;",
        rendered: true,
      },
      {
        id: "header",
        type: "header",
        fields: [{ key: "logoText" }],
        source: "",
        rendered: true,
        skipFieldCheck: true,
      },
    ],
    brandingSpec: { hero: heroBranding },
    ...overrides,
  };
}

test("valid theme has no contract issues", () => {
  assert.deepEqual(validateThemeContract(theme()), []);
});

test("hero section without brandingSpec.hero fails", () => {
  const issues = validateThemeContract(theme({ brandingSpec: {} }));
  assert.equal(issues.length, 1);
  assert.match(issues[0], /brandingSpec\.hero is missing/);
});

test("brandingSpec.hero without a hero section fails", () => {
  const issues = validateThemeContract(
    theme({
      sections: [
        {
          id: "featured",
          type: "featured_products",
          fields: [{ key: "heading" }],
          source: "settings.heading",
          rendered: true,
        },
      ],
    })
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0], /no hero section is declared/);
});

test("declared section without a renderer fails", () => {
  const issues = validateThemeContract(
    theme({
      sections: [
        {
          id: "mystery",
          type: "mystery",
          fields: [],
          source: "",
          rendered: false,
        },
      ],
      brandingSpec: {},
    })
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0], /no renderer handles it/);
});

test("declared field never read by its renderer fails", () => {
  const issues = validateThemeContract(
    theme({
      sections: [
        {
          id: "newsletter",
          type: "newsletter",
          fields: [
            { key: "heading" },
            { key: "deadField" },
          ],
          source: "settings.heading",
          rendered: true,
        },
      ],
      brandingSpec: {},
    })
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0], /field "deadField"/);
});

test("repeater item fields are checked too", () => {
  const issues = validateThemeContract(
    theme({
      sections: [
        {
          id: "service_features",
          type: "service_features",
          fields: [
            {
              key: "items",
              type: "repeater",
              itemFields: [{ key: "icon" }, { key: "missing" }],
            },
          ],
          source: "section.items.map((item) => item.icon)",
          rendered: true,
        },
      ],
      brandingSpec: {},
    })
  );
  assert.equal(issues.length, 1);
  assert.match(issues[0], /field "missing"/);
});

test("bracket access counts as reading a field", () => {
  const issues = validateThemeContract(
    theme({
      sections: [
        {
          id: "newsletter",
          type: "newsletter",
          fields: [{ key: "button-label" }],
          source: 'section["button-label"]',
          rendered: true,
        },
      ],
      brandingSpec: {},
    })
  );
  assert.deepEqual(issues, []);
});
