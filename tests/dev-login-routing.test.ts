import test from "node:test";
import assert from "node:assert/strict";
import { decideDevRoute, devLoginErrorMessage } from "../lib/dev-login/routing";

const at = (path: string, query = "", signedOutBefore = false) =>
  decideDevRoute({ pathname: path, searchParams: new URLSearchParams(query), signedOutBefore });

test("dev routing: plain /login goes to the automatic dev sign-in", () => {
  assert.deepEqual(at("/login"), { kind: "redirect", pathname: "/dev-login", search: "" });
});

test("dev routing: plain /login after a manual sign-out shows the local page", () => {
  assert.deepEqual(at("/login", "", true), { kind: "redirect", pathname: "/login", search: "?local=1" });
});

test("dev routing: /login?local=1 shows the local page with or without the signed-out cookie", () => {
  assert.deepEqual(at("/login", "local=1", true), { kind: "pass" });
  assert.deepEqual(at("/login", "local=1", false), { kind: "pass" });
});

test("dev routing: an unknown store (error=store) does not loop back to /dev-login or sign in as super", () => {
  assert.deepEqual(at("/login", "local=1&error=store", false), { kind: "pass" });
  assert.deepEqual(at("/login", "error=store", false), { kind: "pass" });
});

test("dev routing: a failed sign-in (error=auth) stays on the local page and does not loop", () => {
  assert.deepEqual(at("/login", "local=1&error=auth", false), { kind: "pass" });
  assert.deepEqual(at("/login", "error=auth", true), { kind: "pass" });
});

test("dev routing: /login?form=1 is left to the normal form", () => {
  assert.equal(at("/login", "form=1", false), null);
});

test("dev routing: protected pages send signed-out visits to the dev sign-in or the local page", () => {
  assert.deepEqual(at("/dashboard"), { kind: "redirect", pathname: "/dev-login", search: "?to=%2Fdashboard" });
  assert.deepEqual(at("/admin/stores", "", true), { kind: "redirect", pathname: "/login", search: "?local=1" });
});

test("dev routing: other pages are not handled here", () => {
  assert.equal(at("/store/orion-test"), null);
});

test("dev routing: each error code shows a plain line, and an unknown code still shows one", () => {
  assert.equal(devLoginErrorMessage("store"), "We could not find that test store.");
  assert.equal(devLoginErrorMessage("auth"), "Local sign-in did not work. Try again.");
  assert.equal(devLoginErrorMessage("weird"), "Local sign-in did not work. Try again.");
  assert.equal(devLoginErrorMessage(null), null);
});

import { isLocalLoginView } from "../lib/dev-login/routing";

test("login page: the local view needs a local host, so a live /login?error=auth keeps the normal form", () => {
  assert.equal(isLocalLoginView("pixeocommerce.com", new URLSearchParams("error=auth")), false);
  assert.equal(isLocalLoginView("shop.pixeocommerce.com", new URLSearchParams("local=1")), false);
  assert.equal(isLocalLoginView("localhost", new URLSearchParams("error=auth")), true);
  assert.equal(isLocalLoginView("127.0.0.1", new URLSearchParams("local=1")), true);
  assert.equal(isLocalLoginView("admin.localhost", new URLSearchParams("error=store")), true);
  assert.equal(isLocalLoginView("localhost", new URLSearchParams("")), false);
});
