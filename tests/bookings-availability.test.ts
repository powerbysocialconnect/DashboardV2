import test from "node:test";
import assert from "node:assert/strict";
import { computeAvailability, rankStaffForSlot, type AvailabilityInput } from "@/lib/bookings/availability";
import { dayHasDstTransition, isValidIanaTimezone, localDateMinuteToUtcMs } from "@/lib/bookings/timezone";

function baseInput(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    settings: {
      timezone: "Europe/London",
      minNoticeMins: 60,
      maxAdvanceDays: 60,
      slotStepMins: 30,
    },
    range: { fromDate: "2027-01-12", toDate: "2027-01-12" }, // Tuesday
    nowMs: Date.parse("2027-01-11T09:00:00Z"),
    service: { durationMins: 60, bufferBeforeMins: 0, bufferAfterMins: 0 },
    addons: [],
    eligibleStaff: [{ id: "staff-1", name: "Hannah", sortOrder: 0, isActive: true }],
    requestedStaffId: "staff-1",
    businessHours: [
      { day_of_week: 0, is_closed: true, open_minute: null, close_minute: null },
      { day_of_week: 1, is_closed: false, open_minute: 540, close_minute: 1080 }, // 09:00-18:00
      { day_of_week: 2, is_closed: false, open_minute: 540, close_minute: 1080 },
      { day_of_week: 3, is_closed: false, open_minute: 540, close_minute: 1080 },
      { day_of_week: 4, is_closed: false, open_minute: 540, close_minute: 1080 },
      { day_of_week: 5, is_closed: false, open_minute: 540, close_minute: 1080 },
      { day_of_week: 6, is_closed: false, open_minute: 540, close_minute: 1020 },
    ],
    businessClosures: [],
    staffHours: [
      // Split shift with lunch break 13:00-14:00 (780-840)
      { staff_id: "staff-1", day_of_week: 2, start_minute: 540, end_minute: 780 },
      { staff_id: "staff-1", day_of_week: 2, start_minute: 840, end_minute: 1020 },
    ],
    staffOverrides: [],
    busyBookings: [],
    timeBlocks: [],
    ...overrides,
  };
}

test("validates IANA timezones and rejects bare abbreviations", () => {
  assert.equal(isValidIanaTimezone("Europe/London"), true);
  assert.equal(isValidIanaTimezone("America/New_York"), true);
  assert.equal(isValidIanaTimezone("UTC"), true);
  assert.equal(isValidIanaTimezone("gmt"), false);
  assert.equal(isValidIanaTimezone("Not/A_Zone"), false);
});

test("respects staff breaks, buffers, add-ons, and per-staff duration override", () => {
  const res = computeAvailability(
    baseInput({
      service: { durationMins: 60, bufferBeforeMins: 0, bufferAfterMins: 15 },
      addons: [{ extraDurationMins: 15 }], // total 75m
      busyBookings: [
        {
          id: "b1",
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T09:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T10:00:00Z"),
          bufferBeforeMins: 0,
          bufferAfterMins: 15, // busy until 10:15
          status: "confirmed",
        },
      ],
    })
  );
  const labels = res.slotsByDate["2027-01-12"].map((s) => s.label);
  // Morning window 09:00-13:00, busy 09:00-10:15 -> first free slot at 10:30 (step 30m), 11:00, 11:30 (ends 12:45 <= 13:00)
  // 12:00 would end at 13:15 > 13:00 (break!)
  assert.deepEqual(labels.slice(0, 3), ["10:30", "11:00", "11:30"]);
  assert.ok(!labels.includes("12:00"), "must not cross lunch break");
  assert.ok(labels.includes("14:00"), "afternoon starts at 14:00");
  assert.equal(res.days[0].reason, "available");

  // Per-staff duration override (90m + 15m addon = 105m)
  const resOverride = computeAvailability(
    baseInput({
      addons: [{ extraDurationMins: 15 }],
      eligibleStaff: [
        { id: "staff-1", name: "Hannah", sortOrder: 0, isActive: true, durationOverrideMins: 90 },
      ],
    })
  );
  const lastAfternoon = resOverride.slotsByDate["2027-01-12"].filter((s) => s.label >= "14:00");
  // Afternoon 14:00-17:00 (180m), duration 105m -> 14:00, 14:30, 15:00 (ends 16:45)
  assert.deepEqual(lastAfternoon.map((s) => s.label), ["14:00", "14:30", "15:00"]);
});

test("classifies days as available, full, and closed accurately", () => {
  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2027-01-10", toDate: "2027-01-13" }, // Sun(closed), Mon(no staff hours=closed), Tue(full), Wed(extra_hours=available)
      staffHours: [{ staff_id: "staff-1", day_of_week: 2, start_minute: 540, end_minute: 660 }], // Tue 09:00-11:00
      staffOverrides: [
        { staff_id: "staff-1", override_date: "2027-01-13", kind: "extra_hours", start_minute: 600, end_minute: 720, note: "Extra" },
      ],
      busyBookings: [
        {
          id: "b-full",
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T09:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T11:00:00Z"),
          bufferBeforeMins: 0,
          bufferAfterMins: 0,
          status: "confirmed",
        },
      ],
    })
  );
  const byDate = Object.fromEntries(res.days.map((d) => [d.date, d.reason]));
  assert.equal(byDate["2027-01-10"], "closed"); // Sunday business closed
  assert.equal(byDate["2027-01-11"], "closed"); // Monday no staff hours
  assert.equal(byDate["2027-01-12"], "full"); // Tuesday open, completely booked
  assert.equal(byDate["2027-01-13"], "available"); // Wednesday extra_hours
});

test("respects closures, day_off, live holds vs expired holds, time blocks, and excludeBookingId", () => {
  const nowMs = Date.parse("2027-01-12T08:00:00Z");
  const res = computeAvailability(
    baseInput({
      nowMs,
      settings: { timezone: "Europe/London", minNoticeMins: 90, maxAdvanceDays: 60, slotStepMins: 30 },
      staffHours: [{ staff_id: "staff-1", day_of_week: 2, start_minute: 540, end_minute: 780 }], // 09:00-13:00
      busyBookings: [
        // Live hold at 10:00-11:00 -> blocks
        {
          id: "hold-live",
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T10:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T11:00:00Z"),
          bufferBeforeMins: 0,
          bufferAfterMins: 0,
          status: "held",
          holdExpiresAtMs: nowMs + 600_000,
        },
        // Expired hold at 11:00-12:00 -> ignored!
        {
          id: "hold-expired",
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T11:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T12:00:00Z"),
          bufferBeforeMins: 0,
          bufferAfterMins: 0,
          status: "held",
          holdExpiresAtMs: nowMs - 1000,
        },
      ],
      timeBlocks: [
        // Time block at 12:00-13:00 -> blocks
        {
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T12:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T13:00:00Z"),
        },
      ],
    })
  );
  const labels = res.slotsByDate["2027-01-12"].map((s) => s.label);
  // 09:00 blocked by minNoticeMins=90 (earliest 09:30), 09:30 overlaps live hold 10:00, 10:00 live hold, 11:00 FREE (expired hold), 12:00 time block
  assert.deepEqual(labels, ["11:00"]);

  // Excluding the live hold (e.g. rescheduling) frees 09:30 and 10:00
  const resExclude = computeAvailability(
    baseInput({
      nowMs,
      settings: { timezone: "Europe/London", minNoticeMins: 90, maxAdvanceDays: 60, slotStepMins: 30 },
      staffHours: [{ staff_id: "staff-1", day_of_week: 2, start_minute: 540, end_minute: 780 }],
      busyBookings: [
        {
          id: "hold-live",
          staffId: "staff-1",
          startsAtMs: Date.parse("2027-01-12T10:00:00Z"),
          endsAtMs: Date.parse("2027-01-12T11:00:00Z"),
          bufferBeforeMins: 0,
          bufferAfterMins: 0,
          status: "confirmed",
        },
      ],
      excludeBookingId: "hold-live",
    })
  );
  assert.ok(resExclude.slotsByDate["2027-01-12"].some((s) => s.label === "10:00"));
});

test("UK March spring-forward (2026-03-29): skips non-existent 01:00-02:00 and preserves 8 real hours 09:00-17:00 BST", () => {
  assert.equal(dayHasDstTransition("2026-03-29", "Europe/London"), true);
  const gap = localDateMinuteToUtcMs("2026-03-29", 90, "Europe/London"); // 01:30 doesn't exist
  assert.equal(gap.skipped, true);

  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2026-03-29", toDate: "2026-03-29" }, // Sunday
      nowMs: Date.parse("2026-03-20T00:00:00Z"),
      settings: { timezone: "Europe/London", minNoticeMins: 0, maxAdvanceDays: 60, slotStepMins: 60 },
      businessHours: [{ day_of_week: 0, is_closed: false, open_minute: 540, close_minute: 1020 }], // 09:00-17:00 BST
      staffHours: [{ staff_id: "staff-1", day_of_week: 0, start_minute: 540, end_minute: 1020 }],
    })
  );
  const slots = res.slotsByDate["2026-03-29"];
  assert.equal(slots.length, 8);
  assert.equal(slots[0].startsAtIso, "2026-03-29T08:00:00.000Z"); // 09:00 BST = 08:00Z
  assert.equal(slots[7].endsAtIso, "2026-03-29T16:00:00.000Z"); // 17:00 BST = 16:00Z
  assert.ok(slots[0].label.includes("BST"), `expected BST in label, got ${slots[0].label}`);
});

test("UK October fall-back (2026-10-25): anchors opening to first (BST) occurrence and steps in real elapsed UTC minutes", () => {
  assert.equal(dayHasDstTransition("2026-10-25", "Europe/London"), true);
  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2026-10-25", toDate: "2026-10-25" }, // Sunday
      nowMs: Date.parse("2026-10-20T00:00:00Z"),
      settings: { timezone: "Europe/London", minNoticeMins: 0, maxAdvanceDays: 60, slotStepMins: 60 },
      businessHours: [{ day_of_week: 0, is_closed: false, open_minute: 0, close_minute: 180 }], // 00:00 BST -> 03:00 GMT (4 real hours!)
      staffHours: [{ staff_id: "staff-1", day_of_week: 0, start_minute: 0, end_minute: 180 }],
    })
  );
  const slots = res.slotsByDate["2026-10-25"];
  // 00:00 BST (23:00Z prev day), 01:00 BST (00:00Z), 01:00 GMT (01:00Z), 02:00 GMT (02:00Z)
  assert.equal(slots.length, 4);
  assert.equal(slots[1].label, "01:00 BST");
  assert.equal(slots[2].label, "01:00 GMT");
  assert.equal(slots[2].startsAtMs - slots[1].startsAtMs, 3600_000);
});

test("non-UK timezone (America/New_York) converts local hours accurately", () => {
  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2027-01-12", toDate: "2027-01-12" },
      nowMs: Date.parse("2027-01-10T00:00:00Z"),
      settings: { timezone: "America/New_York", minNoticeMins: 0, maxAdvanceDays: 60, slotStepMins: 60 },
      businessHours: [{ day_of_week: 2, is_closed: false, open_minute: 540, close_minute: 660 }], // 09:00-11:00 EST
      staffHours: [{ staff_id: "staff-1", day_of_week: 2, start_minute: 540, end_minute: 660 }],
    })
  );
  const slots = res.slotsByDate["2027-01-12"];
  assert.equal(slots.length, 2);
  // 09:00 EST (UTC-5) = 14:00Z
  assert.equal(slots[0].startsAtIso, "2027-01-12T14:00:00.000Z");
  assert.equal(slots[0].label, "09:00");
});

test("midnight crossing merges contiguous day D (close 1440) and D+1 (open 0)", () => {
  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2027-01-12", toDate: "2027-01-13" }, // Tue + Wed
      nowMs: Date.parse("2027-01-10T00:00:00Z"),
      settings: { timezone: "Europe/London", minNoticeMins: 0, maxAdvanceDays: 60, slotStepMins: 30 },
      service: { durationMins: 60, bufferBeforeMins: 0, bufferAfterMins: 0 },
      businessHours: [
        { day_of_week: 2, is_closed: false, open_minute: 1380, close_minute: 1440 }, // Tue 23:00-24:00
        { day_of_week: 3, is_closed: false, open_minute: 0, close_minute: 60 }, // Wed 00:00-01:00
      ],
      staffHours: [
        { staff_id: "staff-1", day_of_week: 2, start_minute: 1380, end_minute: 1440 },
        { staff_id: "staff-1", day_of_week: 3, start_minute: 0, end_minute: 60 },
      ],
    })
  );
  const tueLabels = res.slotsByDate["2027-01-12"].map((s) => s.label);
  // 23:30 Tue -> 00:30 Wed must be offered!
  assert.deepEqual(tueLabels, ["23:00", "23:30"]);
});

test("Anyone mode unions eligible staff and rankStaffForSlot picks fairly", () => {
  const res = computeAvailability(
    baseInput({
      requestedStaffId: "any",
      eligibleStaff: [
        { id: "s1", name: "Hannah", sortOrder: 0, isActive: true },
        { id: "s2", name: "Maya", sortOrder: 1, isActive: true },
      ],
      staffHours: [
        { staff_id: "s1", day_of_week: 2, start_minute: 540, end_minute: 660 }, // 09:00-11:00
        { staff_id: "s2", day_of_week: 2, start_minute: 600, end_minute: 720 }, // 10:00-12:00
      ],
    })
  );
  const slot10 = res.slotsByDate["2027-01-12"].find((s) => s.label === "10:00");
  assert.ok(slot10);
  assert.deepEqual(slot10.availableStaffIds, ["s1", "s2"]);

  const ranked = rankStaffForSlot(
    [
      { id: "s1", sortOrder: 0 },
      { id: "s2", sortOrder: 1 },
      { id: "s3", sortOrder: 2 },
    ],
    { s1: 3, s2: 1, s3: 1 },
    { s1: 180, s2: 90, s3: 45 }
  );
  assert.deepEqual(ranked.map((r) => r.id), ["s3", "s2", "s1"]);
});

test("extra_hours outside regular opening hours produces slots unless a business closure overrides the date", () => {
  const res = computeAvailability(
    baseInput({
      range: { fromDate: "2027-01-10", toDate: "2027-01-10" }, // Sunday (normally business closed)
      nowMs: Date.parse("2027-01-09T09:00:00Z"),
      staffOverrides: [
        { staff_id: "staff-1", override_date: "2027-01-10", kind: "extra_hours", start_minute: 600, end_minute: 720, note: "Special Sunday opening" },
      ],
    })
  );
  assert.equal(res.days[0].reason, "available");
  assert.deepEqual(res.slotsByDate["2027-01-10"].map((s) => s.label), ["10:00", "10:30", "11:00"]);

  // A business closure on the same date still overrides extra_hours
  const closedRes = computeAvailability(
    baseInput({
      range: { fromDate: "2027-01-10", toDate: "2027-01-10" },
      nowMs: Date.parse("2027-01-09T09:00:00Z"),
      businessClosures: [{ closure_date: "2027-01-10", reason: "Public holiday" }],
      staffOverrides: [
        { staff_id: "staff-1", override_date: "2027-01-10", kind: "extra_hours", start_minute: 600, end_minute: 720, note: "Special Sunday opening" },
      ],
    })
  );
  assert.equal(closedRes.days[0].reason, "closed");
  assert.equal(closedRes.slotsByDate["2027-01-10"].length, 0);
});
