import assert from "node:assert/strict";
import test from "node:test";
import { buildDateTime, parseDateTime, startingTime } from "@/lib/stalls/dateTimeValue";

test("an empty end date opens at the end of the day", () => {
  assert.deepEqual(startingTime("", "23:59"), { hour: "23", minute: "59" });
});

test("a saved time is kept, including midnight", () => {
  assert.deepEqual(startingTime("2026-12-28T00:00", "23:59"), { hour: "00", minute: "00" });
  assert.deepEqual(startingTime("2026-12-28T09:05", "23:59"), { hour: "09", minute: "05" });
});

test("a value survives being read and written", () => {
  const parts = parseDateTime("2026-12-21T18:30");
  assert.ok(parts);
  assert.equal(buildDateTime(parts), "2026-12-21T18:30");
  assert.equal(parseDateTime("not a date"), null);
});
