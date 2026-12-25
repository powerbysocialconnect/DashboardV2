import test from "node:test";
import assert from "node:assert/strict";
import { getLocalDateParts, localDateMinuteToUtcMs } from "@/lib/bookings/timezone";
import {
  mergeStaffServiceRows,
  syncStaffServices,
  type MergedStaffServiceRow,
} from "@/lib/bookings/staffServices";
import { formatBookingErrorPayload } from "@/lib/bookings/errors";

test("manual booking & block time conversion handles July UK summer time (BST, Europe/London)", () => {
  // 2026-07-15 10:00 BST is 09:00 UTC (1 hour ahead of UTC)
  const startIso = new Date(localDateMinuteToUtcMs("2026-07-15", 600, "Europe/London").utcMs).toISOString();
  assert.equal(startIso, "2026-07-15T09:00:00.000Z");

  // Round-trip back to Europe/London wall clock
  const local = getLocalDateParts(Date.parse(startIso), "Europe/London");
  assert.equal(local.dateKey, "2026-07-15");
  assert.equal(local.minuteOfDay, 600);

  // At 23:30 UTC on 2026-07-14, the website's local date in Europe/London (BST) is already 2026-07-15
  const utcLateNight = Date.parse("2026-07-14T23:30:00.000Z");
  assert.equal(getLocalDateParts(utcLateNight, "Europe/London").dateKey, "2026-07-15");
});

test("manual booking & block time conversion handles non-UK timezones (America/New_York and Asia/Tokyo)", () => {
  // America/New_York in July is EDT (UTC-4): 2026-07-15 09:30 EDT => 13:30 UTC
  const nyIso = new Date(localDateMinuteToUtcMs("2026-07-15", 570, "America/New_York").utcMs).toISOString();
  assert.equal(nyIso, "2026-07-15T13:30:00.000Z");
  const nyLocal = getLocalDateParts(Date.parse(nyIso), "America/New_York");
  assert.equal(nyLocal.dateKey, "2026-07-15");
  assert.equal(nyLocal.minuteOfDay, 570);

  // Asia/Tokyo is JST (UTC+9): 2026-07-15 10:00 JST => 01:00 UTC
  const tokyoIso = new Date(localDateMinuteToUtcMs("2026-07-15", 600, "Asia/Tokyo").utcMs).toISOString();
  assert.equal(tokyoIso, "2026-07-15T01:00:00.000Z");

  // At 16:00 UTC on 2026-07-14, Tokyo's local date is already 2026-07-15 (01:00 JST)
  assert.equal(getLocalDateParts(Date.parse("2026-07-14T16:00:00.000Z"), "Asia/Tokyo").dateKey, "2026-07-15");
});

test("block ending at 24:00 (1440 mins) produces a valid UTC ISO timestamp at next-day local midnight", () => {
  // UK summer (BST): 22:00..24:00 on 2026-07-15 => 21:00Z..23:00Z on 2026-07-15
  const ukStart = new Date(localDateMinuteToUtcMs("2026-07-15", 1320, "Europe/London").utcMs).toISOString();
  const ukEnd = new Date(localDateMinuteToUtcMs("2026-07-15", 1440, "Europe/London").utcMs).toISOString();
  assert.equal(ukStart, "2026-07-15T21:00:00.000Z");
  assert.equal(ukEnd, "2026-07-15T23:00:00.000Z");
  assert.equal(Date.parse(ukEnd) - Date.parse(ukStart), 2 * 3600_000);

  // Non-UK (America/New_York, EDT): 22:00..24:00 on 2026-07-15 => 02:00Z..04:00Z on 2026-07-16
  const nyStart = new Date(localDateMinuteToUtcMs("2026-07-15", 1320, "America/New_York").utcMs).toISOString();
  const nyEnd = new Date(localDateMinuteToUtcMs("2026-07-15", 1440, "America/New_York").utcMs).toISOString();
  assert.equal(nyStart, "2026-07-16T02:00:00.000Z");
  assert.equal(nyEnd, "2026-07-16T04:00:00.000Z");
  assert.equal(Date.parse(nyEnd) - Date.parse(nyStart), 2 * 3600_000);
});

test("mergeStaffServiceRows preserves custom price and duration overrides when omitted", () => {
  const { rows, removedServiceIds } = mergeStaffServiceRows(
    "store-1",
    "staff-1",
    [
      { service_id: "svc-keep" },
      { service_id: "svc-new" },
      { service_id: "svc-clear-price", price_minor_override: null },
      { service_id: "svc-update-price", price_minor_override: 9500 },
    ],
    [
      { service_id: "svc-keep", price_minor_override: 8500, duration_mins_override: 75 },
      { service_id: "svc-removed", price_minor_override: 4000, duration_mins_override: 45 },
      { service_id: "svc-clear-price", price_minor_override: 6000, duration_mins_override: 60 },
      { service_id: "svc-update-price", price_minor_override: 7000, duration_mins_override: 90 },
    ]
  );

  assert.deepEqual(removedServiceIds, ["svc-removed"]);

  const byId = new Map(rows.map((r) => [r.service_id, r]));
  // Omitted fields keep existing custom price and duration
  assert.deepEqual(byId.get("svc-keep"), {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-keep",
    price_minor_override: 8500,
    duration_mins_override: 75,
  });
  // Newly ticked service defaults to null overrides
  assert.deepEqual(byId.get("svc-new"), {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-new",
    price_minor_override: null,
    duration_mins_override: null,
  });
  // Explicit null clears price override while omitted duration stays intact
  assert.deepEqual(byId.get("svc-clear-price"), {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-clear-price",
    price_minor_override: null,
    duration_mins_override: 60,
  });
  // Explicit number updates price override while omitted duration stays intact
  assert.deepEqual(byId.get("svc-update-price"), {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-update-price",
    price_minor_override: 9500,
    duration_mins_override: 90,
  });
});

test("syncStaffServices keeps custom price and duration on team save via PATCH route logic", async () => {
  // Minimal stateful mock of booking_staff_services
  const table: MergedStaffServiceRow[] = [
    {
      store_id: "store-1",
      staff_id: "staff-1",
      service_id: "svc-cut",
      price_minor_override: 8500,
      duration_mins_override: 75,
    },
    {
      store_id: "store-1",
      staff_id: "staff-1",
      service_id: "svc-blowdry",
      price_minor_override: 4500,
      duration_mins_override: 45,
    },
  ];

  const mockAdmin = {
    from(name: string) {
      assert.equal(name, "booking_staff_services");
      return {
        select() {
          const filters: Record<string, string> = {};
          const chain: any = {
            eq(col: string, val: string) {
              filters[col] = val;
              return chain;
            },
            then(resolve: (v: unknown) => void) {
              const data = table.filter(
                (r) => r.store_id === filters.store_id && r.staff_id === filters.staff_id
              );
              resolve({ data, error: null });
            },
          };
          return chain;
        },
        async upsert(rows: MergedStaffServiceRow[]) {
          for (const row of rows) {
            const idx = table.findIndex(
              (r) => r.staff_id === row.staff_id && r.service_id === row.service_id
            );
            if (idx >= 0) table[idx] = { ...row };
            else table.push({ ...row });
          }
          return { error: null };
        },
        delete() {
          const filters: Record<string, any> = {};
          const chain: any = {
            eq(col: string, val: string) {
              filters[col] = val;
              return chain;
            },
            in(col: string, vals: string[]) {
              filters[col] = vals;
              return chain;
            },
            then(resolve: (v: unknown) => void) {
              for (let i = table.length - 1; i >= 0; i--) {
                const r = table[i];
                if (
                  r.store_id === filters.store_id &&
                  r.staff_id === filters.staff_id &&
                  (!filters.service_id || filters.service_id.includes(r.service_id))
                ) {
                  table.splice(i, 1);
                }
              }
              resolve({ error: null });
            },
          };
          return chain;
        },
      };
    },
  };

  // Simulate saveStaffDraft sending only { service_id } for kept + newly added service
  const { error } = await syncStaffServices(mockAdmin, "store-1", "staff-1", [
    { service_id: "svc-cut" },
    { service_id: "svc-colour" },
  ]);
  assert.equal(error, null);

  assert.equal(table.length, 2);
  const cut = table.find((r) => r.service_id === "svc-cut");
  const colour = table.find((r) => r.service_id === "svc-colour");
  assert.deepEqual(cut, {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-cut",
    price_minor_override: 8500,
    duration_mins_override: 75,
  });
  assert.deepEqual(colour, {
    store_id: "store-1",
    staff_id: "staff-1",
    service_id: "svc-colour",
    price_minor_override: null,
    duration_mins_override: null,
  });
});

test("INVALID_STATUS_TRANSITION maps to plain-English 409 message", () => {
  const { status, body } = formatBookingErrorPayload(new Error("INVALID_STATUS_TRANSITION"));
  assert.equal(status, 409);
  assert.equal(body.code, "INVALID_STATUS_TRANSITION");
  assert.equal(body.error, "This booking has already been updated. Refresh to see the latest.");
});
