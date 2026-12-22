import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  filterStoresByType,
  isStallListRow,
  selectAdminSiteRows,
  siteTypeForStore,
} from "@/lib/admin/sitesList";

type SampleRow = {
  id: string;
  lane: string | null;
  current_plan_name: string | null;
  branding_kind: string | null;
};

const sampleRows: SampleRow[] = [
  { id: "stall-lane", lane: "stall", current_plan_name: null, branding_kind: null },
  { id: "stall-plan-pro", lane: null, current_plan_name: "Stall Pro", branding_kind: null },
  { id: "stall-plan-basic", lane: null, current_plan_name: "Stall Basic", branding_kind: null },
  { id: "stall-branding", lane: null, current_plan_name: null, branding_kind: "stall" },
  { id: "store-paid", lane: null, current_plan_name: "Store", branding_kind: null },
  { id: "store-null-lane-no-plan", lane: null, current_plan_name: null, branding_kind: null },
  { id: "website-starter", lane: null, current_plan_name: null, branding_kind: "site" },
];

test("isStallListRow detects stalls by lane, plan name, or branding kind", () => {
  assert.equal(isStallListRow({ lane: "stall" }), true);
  assert.equal(isStallListRow({ current_plan_name: "Stall Pro" }), true);
  assert.equal(isStallListRow({ current_plan_name: "stall-plus" }), true);
  assert.equal(isStallListRow({ branding_kind: "stall" }), true);

  assert.equal(isStallListRow({ lane: null, current_plan_name: "Store", branding_kind: null }), false);
  assert.equal(isStallListRow({ lane: null, current_plan_name: "Starter", branding_kind: null }), false);
  assert.equal(isStallListRow({ lane: null, current_plan_name: null, branding_kind: null }), false);
});

test("filterStoresByType excludes stalls in every type filter while keeping stores, websites, and null-lane stores", () => {
  const all = filterStoresByType(sampleRows, "all");
  assert.deepEqual(
    all.map((r) => [r.id, r.type]),
    [
      ["store-paid", "store"],
      ["store-null-lane-no-plan", "store"],
      ["website-starter", "website"],
    ]
  );

  const storesOnly = filterStoresByType(sampleRows, "store");
  assert.deepEqual(
    storesOnly.map((r) => r.id),
    ["store-paid", "store-null-lane-no-plan"]
  );

  const websitesOnly = filterStoresByType(sampleRows, "website");
  assert.deepEqual(
    websitesOnly.map((r) => r.id),
    ["website-starter"]
  );

  assert.deepEqual(filterStoresByType(sampleRows, "custom"), []);
  assert.equal(siteTypeForStore({ lane: null, current_plan_name: null, branding_kind: null }), "store");
});

test("selectAdminSiteRows excludes stalls from totals and pagination", () => {
  const page0 = selectAdminSiteRows({
    rows: sampleRows,
    type: "all",
    query: "",
    page: 0,
    pageSize: 2,
  });
  assert.equal(page0.total, 3);
  assert.equal(page0.matchedOnlyStalls, false);
  assert.deepEqual(
    page0.pageRows.map((r) => r.id),
    ["store-paid", "store-null-lane-no-plan"]
  );

  const page1 = selectAdminSiteRows({
    rows: sampleRows,
    type: "all",
    query: "",
    page: 1,
    pageSize: 2,
  });
  assert.equal(page1.total, 3);
  assert.deepEqual(
    page1.pageRows.map((r) => r.id),
    ["website-starter"]
  );
});

test("selectAdminSiteRows reports matchedOnlyStalls when a search matches only stalls", () => {
  const stallOnly: SampleRow[] = [
    { id: "lfb", lane: "stall", current_plan_name: "Stall Pro", branding_kind: "stall" },
  ];

  for (const type of ["all", "store", "website"] as const) {
    const res = selectAdminSiteRows({
      rows: stallOnly,
      type,
      query: "lafamous",
      page: 0,
      pageSize: 15,
    });
    assert.equal(res.total, 0);
    assert.equal(res.pageRows.length, 0);
    assert.equal(res.matchedOnlyStalls, true);
  }

  // Empty search with only stalls should NOT show "This is a stall."
  const emptyQuery = selectAdminSiteRows({
    rows: stallOnly,
    type: "all",
    query: "   ",
    page: 0,
    pageSize: 15,
  });
  assert.equal(emptyQuery.matchedOnlyStalls, false);

  // Mixed match (stall + store) returns the store and does NOT set matchedOnlyStalls.
  const mixed = selectAdminSiteRows({
    rows: [
      ...stallOnly,
      { id: "real-store", lane: null, current_plan_name: "Store", branding_kind: null },
    ],
    type: "all",
    query: "la",
    page: 0,
    pageSize: 15,
  });
  assert.equal(mixed.total, 1);
  assert.equal(mixed.matchedOnlyStalls, false);
  assert.deepEqual(
    mixed.pageRows.map((r) => r.id),
    ["real-store"]
  );

  // Mixed match (stall + store) under Website filter yields total 0 and must NOT say "This is a stall."
  const mixedUnderWebsite = selectAdminSiteRows({
    rows: [
      ...stallOnly,
      { id: "real-store", lane: null, current_plan_name: "Store", branding_kind: null },
    ],
    type: "website",
    query: "la",
    page: 0,
    pageSize: 15,
  });
  assert.equal(mixedUnderWebsite.total, 0);
  assert.equal(mixedUnderWebsite.matchedOnlyStalls, false);
});

test("sites route selects lane and pages wire stall-only empty state and Overview filter", () => {
  const root = process.cwd();
  const routeSrc = fs.readFileSync(path.join(root, "app/api/admin/sites/route.ts"), "utf8");
  assert.match(routeSrc, /select\("id, lane, current_plan_name, created_at, branding_kind:branding->>kind"\)/);
  assert.match(routeSrc, /matchedOnlyStalls/);

  const sitesPageSrc = fs.readFileSync(path.join(root, "app/admin/stores/page.tsx"), "utf8");
  assert.match(sitesPageSrc, /This is a stall\./);
  assert.match(sitesPageSrc, /href="\/admin\/stalls"/);
  assert.match(sitesPageSrc, /Stalls &amp; Reports/);

  const overviewSrc = fs.readFileSync(path.join(root, "app/admin/page.tsx"), "utf8");
  assert.match(overviewSrc, /import \{ isStallStore \} from "@\/lib\/stalls\/plans"/);
  assert.match(overviewSrc, /!isStallStore/);
});
