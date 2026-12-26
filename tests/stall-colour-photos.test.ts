import { after, test } from "node:test";
import assert from "node:assert/strict";
import { toStallItem } from "../lib/stalls/item";
import { pickStallChoice, stallCartLine, stallChoicePrompt, startStallChoice, viewStallChoice } from "../lib/stalls/itemChoice";
import { parseStallItemInput, stallItemColumns } from "../lib/stalls/itemInput";
import { rowPhotos, stallVariantsFromItem, stallVariantsPayload } from "../lib/stalls/variantForm";

const prevSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
after(() => {
  if (prevSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupabaseUrl;
});

const url = (n: string) => `https://x.supabase.co/storage/v1/object/public/store-assets/${n}.jpg`;
const photos = ["white1", "white2", "pink1", "pink2", "label"].map(url);
const colours = ["White", "Pink", "Black", "Green"];

/** One dress in 4 colours, no sizes. Green is gone; Black has no photos of its own. */
const row = {
  id: "p1", name: "Linen dress", price: 40, image_urls: photos,
  item_option_photos: { option: "Colour", photos: { White: [photos[0], photos[1]], Pink: [photos[3], photos[2], "https://x/removed.jpg"], Gone: [photos[0]] } },
  product_option_groups: [{ id: "g", name: "Colour", position: 0, product_option_values: colours.map((value, position) => ({ id: value, value, position })) }],
  product_variants: colours.map((value, position) => ({
    id: `v-${value}`, position, active: true, price: value === "Pink" ? 45 : null, stock: [6, 2, 1, 0][position], image_url: null,
    product_variant_options: [{ product_option_values: { id: value, value, option_group_id: "g" } }],
  })),
};

test("picking a colour switches the main photo, the thumbnails, the price and the stock", () => {
  const item = toStallItem(row);
  let picked = startStallChoice(item);
  let view = viewStallChoice(item, picked);
  assert.deepEqual([view.photos, stallChoicePrompt(view)], [photos, "Pick a colour first."]);

  picked = pickStallChoice(item, picked, "Colour", "Pink");
  view = viewStallChoice(item, picked);
  assert.deepEqual(view.photos, [photos[2], photos[3]], "in the order of the item photos, without removed ones");
  assert.deepEqual([view.photoIndex, view.pricePounds, view.stockLabel, stallChoicePrompt(view)], [0, 45, "2 available", ""]);
  assert.equal(stallCartLine(item, picked, view).image, photos[2]);

  view = viewStallChoice(item, { Colour: "White" });
  assert.deepEqual([view.photos, view.stockLabel], [[photos[0], photos[1]], "In stock"]);
  assert.deepEqual(viewStallChoice(item, { Colour: "Black" }).photos, [photos[4]], "never another colour's photos");
  assert.deepEqual(view.options[0].values.map((v) => v.soldOut), [false, false, false, true]);
});

test("the form keeps every colour's photos through load and save", () => {
  const { state } = stallVariantsFromItem(row);
  assert.deepEqual(rowPhotos(state.rows[1]), [photos[2], photos[3]]);
  const parsed = parseStallItemInput({ title: "Linen dress", price: 40, condition: "New", photos, variants: stallVariantsPayload(state) });
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.error);
  const columns = stallItemColumns(parsed.item);
  assert.deepEqual(columns.item_option_photos, { option: "Colour", photos: { White: [photos[0], photos[1]], Pink: [photos[2], photos[3]] } });
  assert.deepEqual(parsed.item.variants?.variants.map((v) => v.image_url), [photos[0], photos[2], null, null]);
});

test("the server drops photos that are not on the item, and leaves saved sets alone when options are not sent", () => {
  const { state } = stallVariantsFromItem(row);
  const sent = stallVariantsPayload(state);
  const base = { title: "Linen dress", price: 40, condition: "New", photos: [photos[0]] };
  const parsed = parseStallItemInput({ ...base, variants: sent });
  assert.ok(parsed.ok);
  assert.deepEqual(stallItemColumns(parsed.item).item_option_photos, { option: "Colour", photos: { White: [photos[0]] } });
  const basic = parseStallItemInput(base);
  assert.ok(basic.ok);
  assert.equal("item_option_photos" in stallItemColumns(basic.item), false);
});

test("a colour named like a built-in shows photos, not a crash", () => {
  for (const name of ["constructor", "__proto__"]) {
    const renamed = JSON.parse(JSON.stringify(row).replaceAll('"Black"', JSON.stringify(name)));
    const item = toStallItem(renamed);
    assert.deepEqual(viewStallChoice(item, { Colour: name }).photos, [photos[4]]);
    const own = JSON.parse(`{"option":"Colour","photos":{"${name}":["${photos[4]}"]}}`);
    assert.deepEqual(viewStallChoice(toStallItem({ ...renamed, item_option_photos: own }), { Colour: name }).photos, [photos[4]]);
  }
});
