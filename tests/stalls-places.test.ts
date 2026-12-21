import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const USER = { id: "22222222-2222-4222-8222-222222222222", email: "seller@example.com" };
let shippingConfig: unknown = {};
let orderCount = 0;
let storeOnMaybe = false;
let storeCountry: string | null = null;
let actor: { id: string; email: string } = USER;
let actorIsAdmin = false;
const OTHER_ADMIN = { id: "33333333-3333-4333-8333-333333333333", email: "support@example.com" };
const state: { inserted: any; patch: any } = {
  inserted: null,
  patch: null,
};

function chain(table: string) {
  let mode: "select" | "insert" | "update" = "select";
  const q: any = {
    select: () => q,
    eq: () => q,
    neq: () => q,
    in: () => q,
    insert(row: Record<string, unknown>) {
      mode = "insert";
      if (table === "stores") state.inserted = row;
      return q;
    },
    update(row: Record<string, unknown>) {
      mode = "update";
      if (table === "stores") state.patch = row;
      return q;
    },
    upsert: async () => ({ error: null }),
    delete: () => q,
    maybeSingle: async () => ({
      data:
        table === "profiles"
          ? { is_admin: false }
          : table === "stores" && storeOnMaybe
            ? { id: "s1", owner_id: USER.id, lane: "stall", current_plan_name: "stall-basic", country: storeCountry, currency: "GBP", stall_shipping_config: shippingConfig }
            : null,
      error: null,
    }),
    single: async () => {
      if (table === "stores" && mode === "insert") {
        return { data: { id: "s1", name: "Pop", subdomain: "pop", lane: "stall", current_plan_name: "stall-basic", seller_type: "private" }, error: null };
      }
      if (table === "stores") {
        return {
          data: { id: "s1", owner_id: USER.id, lane: "stall", branding: {}, current_plan_name: "stall-basic", subdomain: "pop", seller_type: "private", business_contact: null, stall_shipping_config: shippingConfig, country: storeCountry },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    then(resolve: (v: unknown) => void) {
      resolve({ count: table === "orders" ? orderCount : 0, data: [], error: null });
    },
  };
  return q;
}
const admin = { from: (t: string) => chain(t) };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({ auth: { getUser: async () => ({ data: { user: USER }, error: null }) } }),
    createAdminClient: () => admin,
  },
});
mock.module("@/lib/stalls/newStallTheme", { namedExports: { newStallThemeError: async () => null } });
mock.module("@/lib/stalls/emailTriggers", { namedExports: { sendStallWelcomeEmail: async () => undefined } });
mock.module("@/lib/themes/themeEditorAccess", {
  namedExports: {
    assertStoreOwnerOrAdmin: async () => ({
      admin,
      user: actor,
      isAdmin: actorIsAdmin,
      memberRole: actorIsAdmin ? "admin" : "owner",
      setupRequest: null,
      logSaved: (res: Response) => res,
    }),
  },
});

const { parseStallCountry, defaultStallCountry, stallCountryOptions, stallCountryName, parseKnownCountry } = await import(
  "../lib/stalls/places/countries"
);
const { searchPlaces, normalizePlace } = await import("../lib/stalls/places/search");
const { stallLocationLabel } = await import("../lib/stalls/places/label");
const placesRoute = await import("../app/api/stalls/places/route");
const stallsRoute = await import("../app/api/dashboard/stalls/route");
const shippingRoute = await import("../app/api/dashboard/stores/[id]/stall-shipping/route");
const settingsRoute = await import("../app/api/dashboard/stores/[id]/stall-settings/route");

const post = (body: unknown) =>
  stallsRoute.POST(
    new NextRequest("http://localhost/api/dashboard/stalls", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  );
const patch = (body: unknown) =>
  settingsRoute.PATCH(
    new NextRequest("http://localhost/api/dashboard/stores/s1/stall-settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "s1" }) }
  );

describe("country list and validation", () => {
  it("accepts only sellable countries, in any case", () => {
    assert.equal(parseStallCountry("gb"), "GB");
    assert.equal(parseStallCountry(" FR "), "FR");
    assert.equal(parseStallCountry("us"), "US");
    // Known to Stripe but not launched (BR, JP, CA/AU while flagged off), or not a country at all.
    for (const bad of ["BR", "JP", "CA", "AU", "", "XX", "KP", "UK", "GBR", null, undefined, 44, ["GB"]]) {
      assert.equal(parseStallCountry(bad), null, String(bad));
    }
  });
  it("lists UK, then US, then the EU A to Z, with full names", () => {
    const opts = stallCountryOptions();
    const names = opts.map((c: { name: string }) => c.name);
    assert.deepEqual(names.slice(0, 2), ["United Kingdom", "United States"]);
    assert.equal(opts.length, 29);
    const eu = names.slice(2);
    assert.deepEqual(eu, [...eu].sort((a: string, b: string) => a.localeCompare(b, "en")));
    assert.ok(eu.includes("France") && !eu.includes("Brazil"));
    assert.equal(stallCountryName("GB"), "United Kingdom");
  });
  it("still names an older, unsupported country so a saved stall renders", () => {
    assert.equal(parseKnownCountry("br"), "BR");
    assert.equal(stallCountryName("BR"), "Brazil");
    assert.equal(parseKnownCountry("XX"), null);
  });
  it("defaults from the device time zone, then browser region, else United Kingdom", () => {
    // Time zone takes priority over browser language (e.g. UK computer with en-US locale).
    assert.equal(defaultStallCountry(["en-US"], "Europe/London"), "GB");
    assert.equal(defaultStallCountry(["en-GB"], "Europe/Dublin"), "IE");
    assert.equal(defaultStallCountry(["en-GB"], "America/New_York"), "US");
    assert.equal(defaultStallCountry(["en-GB"], "America/Los_Angeles"), "US");
    assert.equal(defaultStallCountry(["en-US"], "Europe/Paris"), "FR");
    assert.equal(defaultStallCountry(["en-US"], "Europe/Berlin"), "DE");
    // Unsupported or unknown time zones fall back to the browser language, then GB.
    assert.equal(defaultStallCountry(["fr-FR"], "Asia/Tokyo"), "FR");
    assert.equal(defaultStallCountry(["en-US"], "America/Toronto"), "US");
    assert.equal(defaultStallCountry(["en-GB"], "America/Toronto"), "GB");
    assert.equal(defaultStallCountry(["en-GB"], "Australia/Sydney"), "GB");
    assert.equal(defaultStallCountry(["en-US"], "Unknown/Zone"), "US");
    // Language-only behavior unchanged when timeZone is omitted or empty.
    assert.equal(defaultStallCountry(["fr-FR", "en"]), "FR");
    assert.equal(defaultStallCountry(["en", "de-DE"]), "DE");
    assert.equal(defaultStallCountry(["en"]), "GB");
    assert.equal(defaultStallCountry(["en-KP"]), "GB");
    assert.equal(defaultStallCountry(["pt-BR", "en-GB"]), "GB");
    assert.equal(defaultStallCountry(["ja-JP"]), "GB");
    assert.equal(defaultStallCountry(undefined), "GB");
  });
});

describe("places search ranking", () => {
  it("needs two letters and a real country", () => {
    assert.deepEqual(searchPlaces("GB", "l"), []);
    assert.deepEqual(searchPlaces("GB", "  "), []);
    assert.deepEqual(searchPlaces("ZZ", "lon"), []);
    assert.deepEqual(searchPlaces(undefined, "lon"), []);
  });
  it("puts prefix matches first, biggest place first, capped at 8", () => {
    const r = searchPlaces("GB", "lon");
    assert.ok(r.length > 0 && r.length <= 8);
    assert.equal(r[0].label, "London, England");
    assert.ok(r.every((p) => normalizePlace(p.name).startsWith("lon")));
  });
  it("ranks an exact name above a bigger prefix match", () => {
    const r = searchPlaces("GB", "leeds");
    assert.equal(r[0].name, "Leeds");
  });
  it("finds a later word after the prefix matches, and ignores accents", () => {
    const r = searchPlaces("US", "angeles");
    assert.ok(r.some((p) => p.name === "Los Angeles"));
    // A full set of prefix matches fills the list before any later-word match.
    assert.ok(!searchPlaces("US", "york").some((p) => p.name === "New York City"));
    assert.ok(searchPlaces("FR", "orleans").some((p) => p.name.startsWith("Orl")));
  });
  it("only returns cities of the chosen country", () => {
    assert.ok(!searchPlaces("FR", "lon").some((p) => p.label === "London, England"));
  });
  it("does not blow up on odd input", () => {
    assert.doesNotThrow(() => searchPlaces("GB", "%%%(( \u0000 " + "x".repeat(500)));
    assert.deepEqual(searchPlaces("GB", ["lon"] as unknown as string), []);
  });
});

describe("GET /api/stalls/places", () => {
  const get = (qs: string) => placesRoute.GET(new NextRequest(`http://localhost/api/stalls/places?${qs}`));
  it("returns suggestions", async () => {
    const res = get("country=GB&q=lon");
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.places[0].label, "London, England");
  });
  it("refuses a missing or unknown country", async () => {
    assert.equal(get("q=lon").status, 400);
    assert.equal(get("country=XX&q=lon").status, 400);
    assert.equal(get("country=BR&q=sao").status, 400);
  });
  it("returns an empty list for text that is too short", async () => {
    const json = await get("country=GB&q=l").json();
    assert.deepEqual(json.places, []);
  });
});

describe("location label on the public stall", () => {
  it("adds the country when the text does not name it", () => {
    assert.equal(stallLocationLabel("Camden, London", "GB"), "Camden, London, United Kingdom");
    assert.equal(stallLocationLabel("Lyon", "FR"), "Lyon, France");
  });
  it("leaves text that already names the country", () => {
    assert.equal(stallLocationLabel("East London, UK", "GB"), "East London, UK");
    assert.equal(stallLocationLabel("Leeds, England", "GB"), "Leeds, England");
    assert.equal(stallLocationLabel("Paris, France", "FR"), "Paris, France");
    assert.equal(stallLocationLabel("Austin, USA", "US"), "Austin, USA");
  });
  it("does not match a country name inside another word", () => {
    assert.equal(stallLocationLabel("Usk", "GB"), "Usk, United Kingdom");
  });
  it("shows nothing extra without a country or without a location", () => {
    assert.equal(stallLocationLabel("Leeds", null), "Leeds");
    assert.equal(stallLocationLabel("", "GB"), "");
    assert.equal(stallLocationLabel("Leeds", "XX"), "Leeds");
    assert.equal(stallLocationLabel("Recife", "BR"), "Recife, Brazil");
  });
});

const S: any = state;
describe("saving the country", () => {
  it("setup refuses a missing or unknown country", async () => {
    for (const country of [undefined, "", "XX", "KP", "BR", "JP", "United Kingdom"]) {
      S.inserted = null;
      const res = await post({ name: "Pop Parcel", slug: "pop-parcel", country });
      assert.equal(res.status, 400, String(country));
      assert.equal(S.inserted, null);
    }
  });
  it("setup saves the code and the matching currency", async () => {
    for (const [country, currency] of [["gb", "GBP"], ["US", "USD"], ["FR", "EUR"]]) {
      S.inserted = null;
      const res = await post({ name: "Pop Parcel", slug: "pop-parcel", country, location: "Somewhere" });
      assert.equal(res.status, 201, country);
      assert.equal(S.inserted?.country, country.toUpperCase());
      assert.equal(S.inserted?.currency, currency);
      assert.equal(S.inserted?.stall_location, "Somewhere");
    }
  });
  it("settings validate the country, and leave it alone when not sent", async () => {
    S.patch = null;
    assert.equal((await patch({ country: "XX" })).status, 400);
    assert.equal((await patch({ country: "BR" })).status, 400);
    assert.equal((await patch({ country: "" })).status, 400);
    assert.equal(S.patch, null);
    await patch({ country: "de", stall_location: "x".repeat(200) });
    assert.equal(S.patch?.country, "DE");
    assert.equal((S.patch?.stall_location as string).length, 80);
    await patch({ stall_bio: "hello" });
    assert.ok(!("country" in (S.patch ?? {})));
  });
  it("settings keep the currency in step with the country", async () => {
    await patch({ country: "US" });
    assert.equal(S.patch?.currency, "USD");
    await patch({ country: "gb" });
    assert.equal(S.patch?.currency, "GBP");
    await patch({ country: "ie" });
    assert.equal(S.patch?.currency, "EUR");
  });
  it("settings refuse a country that disagrees with saved postage", async () => {
    shippingConfig = { countryCode: "GB", services: [] };
    S.patch = null;
    const res = await patch({ country: "FR" });
    assert.equal(res.status, 409);
    assert.equal(S.patch, null);
    assert.equal((await patch({ country: "gb" })).status, 200);
    assert.equal(S.patch?.country, "GB");
    shippingConfig = {};
  });
});

describe("country lock after the first order", () => {
  const LOCKED =
    "Your country can't be changed now because your stall already has orders. Contact support if you need to change it.";
  const reset = () => {
    orderCount = 0;
    storeCountry = null;
    shippingConfig = {};
    actor = USER;
    actorIsAdmin = false;
    S.patch = null;
  };
  it("allows any country change before the first order", async () => {
    reset();
    storeCountry = "GB";
    assert.equal((await patch({ country: "US" })).status, 200);
    assert.equal(S.patch?.country, "US");
    assert.equal(S.patch?.currency, "USD");
  });
  it("refuses a change that would change the currency once there is an order", async () => {
    reset();
    storeCountry = "GB";
    orderCount = 1;
    for (const country of ["US", "FR"]) {
      S.patch = null;
      const res = await patch({ country });
      assert.equal(res.status, 409, country);
      assert.equal((await res.json()).error, LOCKED);
      assert.equal(S.patch, null);
    }
  });
  it("still allows a change that keeps the same currency", async () => {
    reset();
    storeCountry = "FR";
    orderCount = 3;
    assert.equal((await patch({ country: "DE" })).status, 200);
    assert.equal(S.patch?.country, "DE");
    assert.equal(S.patch?.currency, "EUR");
    assert.equal((await patch({ country: "fr" })).status, 200);
  });
  it("does not block saves that do not send a country", async () => {
    reset();
    storeCountry = "GB";
    orderCount = 2;
    assert.equal((await patch({ stall_bio: "hello" })).status, 200);
  });
  it("lets support (a non-owner admin) change it", async () => {
    reset();
    storeCountry = "GB";
    orderCount = 5;
    actor = OTHER_ADMIN;
    actorIsAdmin = true;
    assert.equal((await patch({ country: "US" })).status, 200);
    assert.equal(S.patch?.country, "US");
    reset();
  });
  it("locks on the postage country the same way checkout reads it", async () => {
    reset();
    storeCountry = "FR";
    shippingConfig = { countryCode: "GB", services: [] };
    orderCount = 1;
    assert.equal((await patch({ country: "FR" })).status, 409);
    reset();
  });
  it("the Shipping page refuses a country change that changes currency after an order", async () => {
    reset();
    storeCountry = "GB";
    orderCount = 1;
    storeOnMaybe = true;
    const res: any = await shippingRoute.PATCH(
      new NextRequest("http://localhost/api/dashboard/stores/s1/stall-shipping", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ countryCode: "US", services: [] }),
      }),
      { params: Promise.resolve({ id: "s1" }) }
    );
    assert.equal(res.status, 409, JSON.stringify(await res.clone().json().catch(() => null)));

    assert.equal((await res.json()).error, LOCKED);
    storeOnMaybe = false;
    reset();
  });
  it("the Shipping page only offers same-currency countries once locked", async () => {
    const get = async () => {
      const res: any = await shippingRoute.GET(
        new NextRequest("http://localhost/api/dashboard/stores/s1/stall-shipping"),
        { params: Promise.resolve({ id: "s1" }) }
      );
      return res.json();
    };
    reset();
    storeOnMaybe = true;
    storeCountry = "FR";
    let json = await get();
    assert.equal(json.countryLocked, false);
    assert.ok(json.launchCountries.some((c: any) => c.currency === "GBP"));
    orderCount = 1;
    json = await get();
    assert.equal(json.countryLocked, true);
    const codes = json.launchCountries.map((c: any) => c.countryCode);
    assert.ok(codes.includes("FR") && codes.includes("DE"));
    assert.ok(json.launchCountries.every((c: any) => c.currency === "EUR"));
    assert.ok(!codes.includes("GB") && !codes.includes("US"));
    actor = OTHER_ADMIN;
    actorIsAdmin = true;
    json = await get();
    assert.equal(json.countryLocked, false);
    assert.ok(json.launchCountries.some((c: any) => c.currency === "GBP"));
    storeOnMaybe = false;
    reset();
  });
});
