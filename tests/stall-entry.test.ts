import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStallPlanCheckoutUrls,
  buildStallPlanPath,
  buildStallSetupPath,
  parseStallThemeParam,
  pickSetupTheme,
  resolvePostSetupPath,
  resolveRegisterRedirect,
  stallRegisterHref,
} from "@/lib/stalls/stallEntry";
import { resolveDemoTheme } from "@/lib/stalls/demoStall";

const SETUP_PLUS = "/dashboard/stall/setup?plan=basic&theme=noir-editorial";

test("signed-out visitors stay on the register form", () => {
  assert.equal(
    resolveRegisterRedirect({ signedIn: false, isAdmin: true, plan: "basic", theme: "noir-editorial" }),
    null
  );
});

test("signed in with stall intent goes straight to setup with the theme", () => {
  assert.equal(
    resolveRegisterRedirect({ signedIn: true, isAdmin: false, plan: "basic", theme: "noir-editorial" }),
    SETUP_PLUS
  );
});

test("an admin with stall intent goes to setup, not the Merchant/Admin picker", () => {
  assert.equal(
    resolveRegisterRedirect({ signedIn: true, isAdmin: true, plan: "basic", theme: "noir-editorial" }),
    SETUP_PLUS
  );
});

test("signed in with no stall intent: a seller goes to the dashboard", () => {
  assert.equal(resolveRegisterRedirect({ signedIn: true, isAdmin: false, plan: null }), "/dashboard");
});

test("signed in with no stall intent: an admin gets the picker via /login", () => {
  assert.equal(resolveRegisterRedirect({ signedIn: true, isAdmin: true, plan: null }), "/login");
});

test("signed in with no stall intent honours a safe next and rejects an open redirect", () => {
  assert.equal(
    resolveRegisterRedirect({ signedIn: true, isAdmin: false, plan: null, next: "/dashboard/orders" }),
    "/dashboard/orders"
  );
  assert.equal(
    resolveRegisterRedirect({ signedIn: true, isAdmin: false, plan: null, next: "//evil.example" }),
    "/dashboard"
  );
});

test("theme codes from a URL are restricted to safe lowercase codes", () => {
  assert.equal(parseStallThemeParam("noir-editorial"), "noir-editorial");
  assert.equal(parseStallThemeParam(" Rose-Reverie "), "rose-reverie");
  assert.equal(parseStallThemeParam("../admin"), null);
  assert.equal(parseStallThemeParam("a b"), null);
  assert.equal(parseStallThemeParam("x&plan=pro"), null);
  assert.equal(parseStallThemeParam(""), null);
  assert.equal(parseStallThemeParam(null), null);
});

test("setup preselects only a theme this plan can select", () => {
  const themes = [
    { code: "noir-editorial", selectable: true },
    { code: "mochi-cat", selectable: false },
  ];
  assert.equal(pickSetupTheme("noir-editorial", themes), "noir-editorial");
  assert.equal(pickSetupTheme("mochi-cat", themes), null); // locked on Basic: ignored
  assert.equal(pickSetupTheme("unknown-theme", themes), null);
  assert.equal(pickSetupTheme(null, themes), null);
});

test("setup and register links carry the plan and the theme, and encode them", () => {
  assert.equal(buildStallSetupPath("plus", "rose-reverie"), "/dashboard/stall/setup?plan=plus&theme=rose-reverie");
  assert.equal(buildStallSetupPath("basic", "bad code"), "/dashboard/stall/setup?plan=basic");
  assert.equal(
    stallRegisterHref({ plan: "basic", theme: "noir-editorial", origin: "https://dashboard.pixeocommerce.com/" }),
    "https://dashboard.pixeocommerce.com/register?stall=basic&theme=noir-editorial"
  );
  assert.equal(
    stallRegisterHref({ plan: "plus", theme: "mochi-cat", origin: "https://dashboard.pixeocommerce.com/" }),
    "https://dashboard.pixeocommerce.com/register?stall=plus&theme=mochi-cat"
  );
  assert.equal(
    stallRegisterHref({ plan: "pro", theme: "noir-editorial", origin: "https://dashboard.pixeocommerce.com/" }),
    "https://dashboard.pixeocommerce.com/register?stall=pro&theme=noir-editorial"
  );
  assert.equal(stallRegisterHref({ plan: "basic", theme: "foil-pop", origin: "" }), "/register?stall=basic&theme=foil-pop");
});

test("post-setup redirect sends non-admin Plus/Pro sellers to the plan page with their theme", () => {
  assert.equal(
    resolvePostSetupPath({ wantedPlan: "pro", createdPlanName: "stall-basic", theme: "noir-editorial", isAdmin: false }),
    "/dashboard/stall/plan?plan=pro&theme=noir-editorial"
  );
  assert.equal(
    resolvePostSetupPath({ wantedPlan: "plus", createdPlanName: "stall-basic", theme: "sneaker-flare", isAdmin: false }),
    "/dashboard/stall/plan?plan=plus&theme=sneaker-flare"
  );
  assert.equal(
    resolvePostSetupPath({ wantedPlan: "basic", createdPlanName: "stall-basic", theme: "kicks-vault", isAdmin: false }),
    "/dashboard/stall/items/new"
  );
  assert.equal(
    resolvePostSetupPath({ wantedPlan: "pro", createdPlanName: "stall-basic", theme: "noir-editorial", isAdmin: true }),
    "/dashboard/stall/items/new"
  );
  assert.equal(
    resolvePostSetupPath({ wantedPlan: "pro", createdPlanName: "stall-pro", theme: "noir-editorial", isAdmin: false }),
    "/dashboard/stall/items/new"
  );
  assert.equal(buildStallPlanPath("pro", "bad code"), "/dashboard/stall/plan?plan=pro");
});

test("checkout return URLs preserve validated theme codes on both success and cancel", () => {
  assert.deepEqual(buildStallPlanCheckoutUrls("https://dashboard.pixeocommerce.com/", "pro", "noir-editorial"), {
    successUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan?subscribed=pro&theme=noir-editorial",
    cancelUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan?cancelled=1&plan=pro&theme=noir-editorial",
  });
  assert.deepEqual(buildStallPlanCheckoutUrls("https://dashboard.pixeocommerce.com", "plus", "../evil"), {
    successUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan?subscribed=plus",
    cancelUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan?cancelled=1&plan=plus",
  });
  assert.equal(resolveDemoTheme("noir-editorial")?.code, "noir-editorial");
  assert.equal(resolveDemoTheme("la-famous-boutique"), null);
  assert.equal(resolveDemoTheme("does-not-exist"), null);
});
