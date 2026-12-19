import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getThemeByCode } from "../lib/themes/registry";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import {
  CONFIRMED_SAMPLES_KEY,
  getLiveSampleFieldState,
  isLiveSampleListItem,
  isUnconfirmedSample,
} from "../lib/themes/liveHonestWords";

const ALL_CODES = [
  "beauty-klub",
  "core",
  "glowing",
  "morrowfen",
  "motion",
  "northform",
  "rosethimble",
  "sableacre",
  "velune",
];

interface SampleList {
  code: string;
  sectionId: string;
  sectionType: string;
  fieldKey: string;
  items: Record<string, unknown>[];
  values: Record<string, unknown>;
  canConfirm: boolean;
}

/** Every default list field that still holds sample words, across all 9 themes. */
function sampleLists(): SampleList[] {
  const out: SampleList[] = [];
  for (const code of ALL_CODES) {
    const theme = getThemeByCode(code)!;
    const defaults = buildDefaultThemeConfig(theme);
    for (const def of theme.editableSections) {
      const values = (defaults.sections[def.id] ?? {}) as Record<string, unknown>;
      for (const field of def.fields) {
        if (field.type !== "repeater") continue;
        const value = values[field.key] ?? field.defaultValue;
        const ctx = { ...values, id: def.id, type: def.type };
        const state = getLiveSampleFieldState(code, String(def.type), def.id, field.key, value, ctx);
        if (!state || state.kind !== "sample") continue;
        out.push({
          code,
          sectionId: def.id,
          sectionType: String(def.type),
          fieldKey: field.key,
          items: Array.isArray(value) ? (value as Record<string, unknown>[]) : [],
          values,
          canConfirm: state.canConfirm,
        });
      }
    }
  }
  return out;
}

const ctxOf = (l: SampleList, extra: Record<string, unknown> = {}) => ({
  ...l.values,
  ...extra,
  id: l.sectionId,
  type: l.sectionType,
});

test("every untouched sample list item is marked on its closed row", () => {
  const lists = sampleLists();
  assert.ok(lists.length >= 10, `expected sample lists across themes, found ${lists.length}`);
  for (const l of lists) {
    for (const item of l.items) {
      assert.equal(
        isLiveSampleListItem(l.code, l.sectionType, l.sectionId, l.fieldKey, item, ctxOf(l)),
        true,
        `${l.code}/${l.sectionId}.${l.fieldKey}: sample item not marked`
      );
    }
  }
});

test("an item the owner rewrote is not marked; the untouched ones still are", () => {
  for (const l of sampleLists()) {
    if (l.items.length < 2) continue;
    const textKey = Object.keys(l.items[0]).find((k) => typeof l.items[0][k] === "string" && String(l.items[0][k]).trim());
    if (!textKey) continue;
    const edited = { ...l.items[0], [textKey]: "Owner words here" };
    assert.equal(
      isLiveSampleListItem(l.code, l.sectionType, l.sectionId, l.fieldKey, edited, ctxOf(l)),
      false,
      `${l.code}/${l.sectionId}.${l.fieldKey}: owner item still marked`
    );
    assert.equal(
      isLiveSampleListItem(l.code, l.sectionType, l.sectionId, l.fieldKey, l.items[1], ctxOf(l)),
      true,
      `${l.code}/${l.sectionId}.${l.fieldKey}: untouched item lost its marker`
    );
  }
});

test("confirmed words lose the marker, claims keep it even when listed as confirmed", () => {
  let confirmable = 0;
  let claims = 0;
  for (const l of sampleLists()) {
    const value = l.items;
    const ctx = ctxOf(l, { [CONFIRMED_SAMPLES_KEY]: [l.fieldKey] });
    const state = getLiveSampleFieldState(l.code, l.sectionType, l.sectionId, l.fieldKey, value, ctx);
    if (l.canConfirm) {
      confirmable++;
      assert.equal(isUnconfirmedSample(state), false, `${l.code}/${l.sectionId}.${l.fieldKey}: confirmed list still marked`);
    } else {
      claims++;
      assert.equal(isUnconfirmedSample(state), true, `${l.code}/${l.sectionId}.${l.fieldKey}: claim lost its marker`);
    }
  }
  assert.ok(confirmable > 0 && claims > 0, "expected both confirmable lists and claim lists");
});

test("the editor shows the marker only on closed lines", () => {
  const src = readFileSync("components/theme-editor/ThemeFieldEditor.tsx", "utf8");
  assert.match(src, /\{!isOpen && sampleItem && <SampleWordsMarker \/>\}/, "closed list row marker");
  assert.match(src, /\{!moreOpen && sampleInRowMore && <SampleWordsMarker \/>\}/, "row More options marker");
  assert.match(src, /\{!moreOpen && moreHasSample && \(/, "part More options marker");
  assert.match(src, /moreHasSample = more\.some\(\(f\) => isUnconfirmedSample\(sampleStateOf\(f\)\)\)/);
  assert.match(src, /isSampleItem=\{\s*isUnconfirmedSample\(liveSampleState\)/);
});
