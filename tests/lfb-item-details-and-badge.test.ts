import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseStallItemInput, stallItemColumns } from "../lib/stalls/itemInput";
import { toStallItem } from "../lib/stalls/item";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { theme as laFamousTheme } from "../themes/la-famous-boutique/definition";

test("parseStallItemInput and stallItemColumns handle careNotes safely", () => {
  const base = {
    title: "Silk Midi Dress",
    price: "49.00",
    condition: "New",
    quantity: 1,
    oneOfOne: true,
    photos: [],
  };

  // Multi-line care notes preserved.
  const withCare = parseStallItemInput({
    ...base,
    careNotes: "100% silk\nHand wash cold\nDry flat",
  });
  assert.equal(withCare.ok, true);
  if (withCare.ok) {
    assert.equal(withCare.item.careNotes, "100% silk\nHand wash cold\nDry flat");
    assert.equal(stallItemColumns(withCare.item).care_notes, "100% silk\nHand wash cold\nDry flat");
  }

  // Empty string clears saved care_notes to null.
  const cleared = parseStallItemInput({ ...base, careNotes: "   " });
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.equal(cleared.item.careNotes, null);
    assert.equal(stallItemColumns(cleared.item).care_notes, null);
  }

  // Omitted leaves existing care_notes untouched.
  const omitted = parseStallItemInput(base);
  assert.equal(omitted.ok, true);
  if (omitted.ok) {
    assert.equal("care_notes" in stallItemColumns(omitted.item), false);
  }

  // Digital item always clears care_notes.
  const digital = parseStallItemInput({
    ...base,
    itemType: "digital",
    careNotes: "Wash cold",
  });
  assert.equal(digital.ok, true);
  if (digital.ok) {
    assert.equal(digital.item.careNotes, null);
    assert.equal(stallItemColumns(digital.item).care_notes, null);
  }
});

test("toStallItem maps care_notes and hides it for digital or empty rows", () => {
  const physical = toStallItem({
    id: "p1",
    name: "Linen Shirt",
    price: 25,
    item_type: "physical",
    care_notes: "100% linen\nWash at 30°C",
  });
  assert.equal(physical.careNotes, "100% linen\nWash at 30°C");

  const empty = toStallItem({
    id: "p2",
    name: "500GB SSD",
    price: 0.3,
    item_type: "physical",
    care_notes: null,
  });
  assert.equal(empty.careNotes, undefined);

  const digital = toStallItem({
    id: "p3",
    name: "Preset Pack",
    price: 10,
    item_type: "digital",
    care_notes: "Should not appear",
  });
  assert.equal(digital.careNotes, undefined);
});

test("la-famous-boutique defines empty live-safe item_page.deliveryReturns", () => {
  const itemSec = laFamousTheme.editableSections?.find((s) => s.id === "item_page");
  assert.ok(itemSec, "item_page section should exist");
  assert.deepEqual(itemSec.pages, ["product"]);
  const field = itemSec.fields.find((f) => f.key === "deliveryReturns");
  assert.ok(field, "deliveryReturns field should exist");
  assert.equal(field.type, "textarea");
  assert.equal(field.defaultValue, "");
  assert.equal(field.liveValue, "");

  const live = buildDefaultThemeConfig(laFamousTheme, { live: true });
  assert.equal(live.sections?.item_page?.deliveryReturns ?? "", "");
});

test("LaFamousItemPage hides empty details/care on live stalls and uses 4px badges", () => {
  const root = path.resolve(process.cwd(), "themes/la-famous-boutique");
  const tsx = fs.readFileSync(path.join(root, "LaFamousItemPage.tsx"), "utf8");
  const css = fs.readFileSync(path.join(root, "la-famous.css"), "utf8");

  assert.ok(tsx.includes('sec("item_page")'));
  assert.ok(tsx.includes("showDetails = isSample || Boolean(descriptionText)"));
  assert.ok(tsx.includes("showCare = isSample || Boolean(careText)"));
  assert.ok(tsx.includes('lfb-item-badge is-one'));
  assert.ok(tsx.includes('lfb-item-badge is-sold'));
  assert.ok(css.includes("border-radius: 4px;"));
  assert.ok(css.includes("white-space: pre-line;"));
});
