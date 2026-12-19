import test from "node:test";
import assert from "node:assert/strict";
import { storeNameFit } from "../components/themes/shared/storeNameFit";

const size = { phone: "20px", desktop: "38px", letter: [0.6, 0.6] as [number, number] };

test("a long single-word store name gets the one-line fit", () => {
  const fit = storeNameFit(" Lafamousboutique ", size);
  assert.equal(fit?.className, "pc-name-fit");
  assert.equal((fit?.style as Record<string, string>)["--pc-name-width-phone"], "9.6");
});

test("names with spaces, short names and empty names keep the theme's own size", () => {
  for (const name of ["Morrow Fen Studio", "Aurelle", "", "   "]) assert.equal(storeNameFit(name, size), null);
});
