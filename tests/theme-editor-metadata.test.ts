import { test } from "node:test";
import assert from "node:assert/strict";
import { inferFieldLevel, MAX_SIMPLE_FIELDS_PER_SECTION } from "../lib/themes/fieldFiltering";

const CODES = ["beauty-klub", "core", "glowing", "morrowfen", "motion", "northform", "rosethimble", "sableacre", "velune"];

async function load(code: string): Promise<any> {
  const mod: any = await import(`../themes/${code}/definition.ts`);
  return mod.default ?? mod.theme;
}

// Words an owner should never read in the editor.
// Words inside straight quotes are sample words the store really shows, not editor wording.
const JARGON = /\banchor\b|\bslug\b|\burl\b|\bcollection\b|\boverlay\b|\balt text\b|\bmarquee\b|\bcta\b|\bsku\b|\bsource\b/i;

for (const code of CODES) {
  test(`${code}: at most ${MAX_SIMPLE_FIELDS_PER_SECTION} simple fields per section`, async () => {
    const def = await load(code);
    for (const s of def.editableSections) {
      const simple = s.fields.filter((f: any) => inferFieldLevel(f) === "simple");
      assert.ok(simple.length <= MAX_SIMPLE_FIELDS_PER_SECTION, `${code}/${s.id} has ${simple.length} simple fields`);
    }
  });

  test(`${code}: visibleWhen points at a sibling field`, async () => {
    const def = await load(code);
    for (const s of def.editableSections) {
      const keys = new Set(s.fields.map((f: any) => f.key));
      for (const f of s.fields) {
        if (f.visibleWhen) assert.ok(keys.has(f.visibleWhen.field), `${code}/${s.id}.${f.key} depends on missing ${f.visibleWhen.field}`);
      }
    }
  });

  test(`${code}: no jargon in section, field or repeater item labels`, async () => {
    const def = await load(code);
    const bad: string[] = [];
    const check = (where: string, text: unknown) => {
      if (typeof text === "string" && JARGON.test(text.replace(/"[^"]*"/g, ""))) bad.push(`${where}: "${text}"`);
    };
    for (const t of def.editableTokens ?? []) check(`${code} token ${t.key}`, t.label);
    for (const s of def.editableSections) {
      check(`${code}/${s.id} label`, s.label);
      check(`${code}/${s.id} hint`, s.hint);
      for (const f of s.fields) {
        check(`${code}/${s.id}.${f.key}`, f.label);
        check(`${code}/${s.id}.${f.key} hint`, f.hint);
        for (const i of f.itemFields ?? []) check(`${code}/${s.id}.${f.key}.${i.key}`, i.label);
      }
    }
    assert.deepEqual(bad, []);
  });
}

test("the page zone is explicit for header and footer parts", async () => {
  const def = await load("beauty-klub");
  const zone = (id: string) => def.editableSections.find((s: any) => s.id === id)?.zone;
  assert.equal(zone("header"), "header");
  assert.equal(zone("category_nav"), "header");
  assert.equal(zone("footer"), "footer");
});
