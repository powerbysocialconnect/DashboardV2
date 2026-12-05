import test from "node:test";
import assert from "node:assert/strict";
import { getNoStoreState } from "../../lib/dashboard/no-store-state.ts";

test("no-store state prompts users without a Vision Form to complete it", () => {
  assert.deepEqual(getNoStoreState(false), {
    title: "Complete your Vision Form",
    body: "Tell us about your brand so we can build your store.",
    primaryLabel: "Complete your Vision Form",
    primaryHref: "https://www.pixeocommerce.com/vision-form",
  });
});

test("no-store state sends users with a Vision Form to create their store", () => {
  assert.deepEqual(getNoStoreState(true), {
    title: "Create your store",
    body: "We've got your Vision Form. Next, create your store.",
    primaryLabel: "Create a store",
    primaryHref: "https://www.pixeocommerce.com/dashboard",
  });
});
