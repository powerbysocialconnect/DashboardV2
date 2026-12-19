import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isFieldVisibleByCondition,
  isPairableField,
  TWO_COLUMN_MIN_PANEL_WIDTH,
  MAX_VISIBLE_PART_CONTROLS,
  MAX_VISIBLE_ROW_FIELDS,
  splitPartFields,
  splitRowFields,
} from "../lib/themes/fieldFiltering";
import { isSectionFieldVisible } from "../lib/themes/productSourceVisibility";

const CODES = ["beauty-klub", "core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"];

async function load(code: string): Promise<any> {
  const mod: any = await import(`../themes/${code}/definition.ts`);
  return mod.default ?? mod.theme;
}

/** Values as the editor starts: each field at its default. */
function defaultValues(fields: any[]): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const f of fields) values[f.key] = f.defaultValue;
  return values;
}

function visibleFields(section: any, values: Record<string, unknown>): any[] {
  return section.fields.filter(
    (f: any) => isSectionFieldVisible(section.fields, values, f.key) && isFieldVisibleByCondition(f, values)
  );
}

for (const code of CODES) {
  test(`${code}: a part shows at most ${MAX_VISIBLE_PART_CONTROLS} controls on open`, async () => {
    const def = await load(code);
    for (const section of def.editableSections) {
      const values = defaultValues(section.fields);
      const visible = visibleFields(section, values);
      const { main, more } = splitPartFields(visible, MAX_VISIBLE_PART_CONTROLS - (section.supportsToggle !== false ? 1 : 0));
      const toggle = section.supportsToggle !== false ? 1 : 0;
      // A repeater counts as one control: its rows are closed.
      assert.ok(
        main.length + toggle <= MAX_VISIBLE_PART_CONTROLS,
        `${code}/${section.id} shows ${main.length + toggle} controls on open`
      );
      assert.equal(main.length + more.length, visible.length, `${code}/${section.id} lost a field`);
    }
  });

  test(`${code}: every visible field is reachable (main or More options)`, async () => {
    const def = await load(code);
    for (const section of def.editableSections) {
      const values = defaultValues(section.fields);
      const visible = visibleFields(section, values);
      const { main, more } = splitPartFields(visible, MAX_VISIBLE_PART_CONTROLS - (section.supportsToggle !== false ? 1 : 0));
      const reachable = new Set([...main, ...more].map((f: any) => f.key));
      for (const f of visible) {
        assert.ok(reachable.has(f.key), `${code}/${section.id}.${f.key} is not reachable`);
      }
    }
  });

  test(`${code}: list rows show at most ${MAX_VISIBLE_ROW_FIELDS} fields and keep every item field`, async () => {
    const def = await load(code);
    for (const section of def.editableSections) {
      for (const field of section.fields) {
        if (field.type !== "repeater" || !Array.isArray(field.itemFields)) continue;
        const { main, more } = splitRowFields(field.itemFields);
        assert.ok(main.length <= MAX_VISIBLE_ROW_FIELDS, `${code}/${section.id}.${field.key} row shows ${main.length} fields`);
        assert.equal(main.length + more.length, field.itemFields.length, `${code}/${section.id}.${field.key} lost an item field`);
        for (const f of field.itemFields.filter((x: any) => x.required)) {
          assert.ok(main.includes(f), `${code}/${section.id}.${field.key}.${f.key} is required but hidden`);
        }
      }
    }
  });
}

test("splitPartFields: required fields stay on the main side even past the cap", () => {
  const mk = (key: string, extra: Record<string, unknown> = {}) => ({ key, type: "text", label: key, level: "simple", ...extra });
  const fields = [
    mk("a"), mk("b"), mk("c"), mk("d"), mk("e"), mk("f"),
    mk("g", { required: true }),
    mk("h", { level: "advanced" }),
  ];
  const { main, more } = splitPartFields(fields as any, 6);
  assert.ok(main.some((f: any) => f.key === "g"), "required field g must be on the main side");
  assert.ok(more.some((f: any) => f.key === "h"), "advanced field h belongs behind More options");
  assert.equal(main.length + more.length, fields.length);
});

test("splitPartFields: never more than the capacity on the main side, unless a field is required", () => {
  const fields = Array.from({ length: 10 }, (_, i) => ({ key: `k${i}`, type: "text", label: `k${i}`, level: "simple" }));
  const { main, more } = splitPartFields(fields as any, 6);
  assert.equal(main.length, 6);
  assert.equal(more.length, 4);
});

// The desktop side panel is 380px wide with 16px padding on each side and a 1px border: 347px of content.
const DESKTOP_PANEL_CONTENT_WIDTH = 380 - 2 * 16 - 1;

test("two columns: the limit fits the desktop side panel", () => {
  assert.equal(TWO_COLUMN_MIN_PANEL_WIDTH, 320);
  assert.ok(TWO_COLUMN_MIN_PANEL_WIDTH <= DESKTOP_PANEL_CONTENT_WIDTH, "pairs must fit the 347px panel content");
});

test("two columns: colours, numbers, short choices and button text pair; links and long choices do not", () => {
  const f = (over: Record<string, unknown>) => ({ key: "x", type: "text", label: "x", ...over });
  assert.equal(isPairableField(f({ type: "color" }) as any), true);
  assert.equal(isPairableField(f({ type: "number" }) as any), true);
  assert.equal(isPairableField(f({ type: "select", options: [{ label: "Left", value: "l" }, { label: "Right", value: "r" }] }) as any), true);
  assert.equal(isPairableField(f({ type: "select", options: [{ label: "A very long choice name", value: "a" }] }) as any), false);
  assert.equal(isPairableField(f({ key: "buttonText" }) as any), true);
  assert.equal(isPairableField(f({ key: "buttonLink", type: "url" }) as any), false);
  assert.equal(isPairableField(f({ key: "title" }) as any), false);
  assert.equal(isPairableField(f({ key: "body", type: "textarea" }) as any), false);
});
