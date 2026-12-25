import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Use PGlite via the repo's migration harness so every test exercises real
// PostgreSQL transactions, constraints, exclusion indexes, and SECURITY DEFINER RPCs.
async function openAtomicSavesDb() {
  const modPath = path.resolve(process.cwd(), "scripts/pglite-db.mjs");
  const { openMigratedDb } = await import(pathToFileURL(modPath).href);
  const migPath = path.resolve(
    process.cwd(),
    "supabase/migrations/20261225190000_bookings_atomic_saves.sql"
  );
  const db = await openMigratedDb(migPath);

  const userId = crypto.randomUUID();
  const storeA = crypto.randomUUID();
  const storeB = crypto.randomUUID();
  const svcA = crypto.randomUUID();
  const svcB = crypto.randomUUID();
  const staffA = crypto.randomUUID();
  const staffB = crypto.randomUUID();

  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'owner@atomic.test')`, [userId]);
  await db.query(
    `INSERT INTO public.stores (id, owner_id, name, subdomain) VALUES ($1, $3, 'Store A', 'store-a'), ($2, $3, 'Store B', 'store-b')`,
    [storeA, storeB, userId]
  );
  await db.query(
    `INSERT INTO public.booking_services (id, store_id, name, duration_mins, price_type, price_minor)
     VALUES ($1, $3, 'Haircut A', 60, 'fixed', 5000), ($2, $4, 'Haircut B', 60, 'fixed', 5000)`,
    [svcA, svcB, storeA, storeB]
  );
  await db.query(
    `INSERT INTO public.booking_staff (id, store_id, name)
     VALUES ($1, $3, 'Alice'), ($2, $4, 'Bob')`,
    [staffA, staffB, storeA, storeB]
  );

  return { db, storeA, storeB, svcA, svcB, staffA, staffB };
}

test("atomic save #1: booking_service_addons replaces normally, rolls back on refused insert, and refuses foreign service_id", async () => {
  const { db, storeA, svcA, svcB } = await openAtomicSavesDb();
  try {
    // Normal save
    await db.query(
      `SELECT public.replace_booking_service_addons_atomic($1, $2, $3::jsonb)`,
      [
        storeA,
        svcA,
        JSON.stringify([
          { name: "Scalp Massage", extra_duration_mins: 15, extra_price_minor: 1200, is_active: true },
          { name: "Gloss Treatment", extra_duration_mins: 20, extra_price_minor: 1800, is_active: true },
        ]),
      ]
    );
    const initial = await db.query(
      `SELECT name, extra_duration_mins, extra_price_minor FROM public.booking_service_addons WHERE service_id = $1 ORDER BY sort_order`,
      [svcA]
    );
    assert.deepEqual(
      initial.rows.map((r: any) => r.name),
      ["Scalp Massage", "Gloss Treatment"]
    );

    // Refused insert (extra_duration_mins > 360 violates CHECK) leaves old rows unchanged
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_service_addons_atomic($1, $2, $3::jsonb)`, [
          storeA,
          svcA,
          JSON.stringify([{ name: "Invalid Extra", extra_duration_mins: 999, extra_price_minor: 500 }]),
        ]),
      /booking_service_addons_extra_duration_mins_check|check constraint/i
    );
    const afterFail = await db.query(
      `SELECT name FROM public.booking_service_addons WHERE service_id = $1 ORDER BY sort_order`,
      [svcA]
    );
    assert.deepEqual(
      afterFail.rows.map((r: any) => r.name),
      ["Scalp Massage", "Gloss Treatment"]
    );

    // Another store's service_id is refused
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_service_addons_atomic($1, $2, $3::jsonb)`, [
          storeA,
          svcB,
          JSON.stringify([{ name: "Cross-store", extra_duration_mins: 10, extra_price_minor: 500 }]),
        ]),
      /SERVICE_NOT_FOUND/
    );
  } finally {
    await db.close();
  }
});

test("atomic save #2: booking_staff_services (service team overrides) replaces normally, rolls back on refused insert, and refuses foreign staff_id/service_id", async () => {
  const { db, storeA, svcA, svcB, staffA, staffB } = await openAtomicSavesDb();
  try {
    // Normal save
    await db.query(
      `SELECT public.replace_booking_service_staff_overrides_atomic($1, $2, $3::jsonb)`,
      [
        storeA,
        svcA,
        JSON.stringify([
          { staff_id: staffA, enabled: true, price_minor_override: 6500, duration_mins_override: 75 },
        ]),
      ]
    );
    const initial = await db.query(
      `SELECT staff_id, price_minor_override, duration_mins_override FROM public.booking_staff_services WHERE service_id = $1`,
      [svcA]
    );
    assert.equal(initial.rows.length, 1);
    assert.equal(initial.rows[0].price_minor_override, 6500);
    assert.equal(initial.rows[0].duration_mins_override, 75);

    // Refused insert (negative price violates CHECK) leaves old rows unchanged
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_service_staff_overrides_atomic($1, $2, $3::jsonb)`, [
          storeA,
          svcA,
          JSON.stringify([{ staff_id: staffA, enabled: true, price_minor_override: -50 }]),
        ]),
      /check constraint|price_minor_override/i
    );
    const afterFail = await db.query(
      `SELECT staff_id, price_minor_override FROM public.booking_staff_services WHERE service_id = $1`,
      [svcA]
    );
    assert.equal(afterFail.rows.length, 1);
    assert.equal(afterFail.rows[0].price_minor_override, 6500);

    // Another store's staff_id is refused and leaves old rows unchanged
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_service_staff_overrides_atomic($1, $2, $3::jsonb)`, [
          storeA,
          svcA,
          JSON.stringify([{ staff_id: staffB, enabled: true, price_minor_override: 7000 }]),
        ]),
      /INVALID_STAFF_ID/
    );
    const afterForeignStaff = await db.query(
      `SELECT staff_id, price_minor_override FROM public.booking_staff_services WHERE service_id = $1`,
      [svcA]
    );
    assert.equal(afterForeignStaff.rows.length, 1);
    assert.equal(afterForeignStaff.rows[0].price_minor_override, 6500);

    // Another store's service_id is refused
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_service_staff_overrides_atomic($1, $2, $3::jsonb)`, [
          storeA,
          svcB,
          JSON.stringify([{ staff_id: staffA, enabled: true }]),
        ]),
      /SERVICE_NOT_FOUND/
    );
  } finally {
    await db.close();
  }
});

test("atomic save #3: booking_staff_hours replaces normally, rolls back on overlapping shifts, and refuses foreign staff_id", async () => {
  const { db, storeA, staffA, staffB } = await openAtomicSavesDb();
  try {
    // Normal save
    await db.query(
      `SELECT public.replace_booking_staff_hours_atomic($1, $2, $3::jsonb)`,
      [
        storeA,
        staffA,
        JSON.stringify([
          { day_of_week: 1, start_minute: 540, end_minute: 720 },
          { day_of_week: 1, start_minute: 780, end_minute: 1020 },
        ]),
      ]
    );
    const initial = await db.query(
      `SELECT day_of_week, start_minute, end_minute FROM public.booking_staff_hours WHERE staff_id = $1 ORDER BY start_minute`,
      [staffA]
    );
    assert.equal(initial.rows.length, 2);

    // Overlapping shifts trigger booking_staff_hours_no_overlap and roll back DELETE so old shifts stay intact
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_staff_hours_atomic($1, $2, $3::jsonb)`, [
          storeA,
          staffA,
          JSON.stringify([
            { day_of_week: 1, start_minute: 540, end_minute: 780 },
            { day_of_week: 1, start_minute: 720, end_minute: 1020 },
          ]),
        ]),
      /booking_staff_hours_no_overlap|conflicting key value/i
    );
    const afterOverlap = await db.query(
      `SELECT start_minute, end_minute FROM public.booking_staff_hours WHERE staff_id = $1 ORDER BY start_minute`,
      [staffA]
    );
    assert.deepEqual(afterOverlap.rows, [
      { start_minute: 540, end_minute: 720 },
      { start_minute: 780, end_minute: 1020 },
    ]);

    // Another store's staff_id is refused
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_staff_hours_atomic($1, $2, $3::jsonb)`, [
          storeA,
          staffB,
          JSON.stringify([{ day_of_week: 2, start_minute: 540, end_minute: 1020 }]),
        ]),
      /STAFF_NOT_FOUND/
    );
  } finally {
    await db.close();
  }
});

test("atomic save #4: booking_staff_overrides replaces normally, rolls back on refused insert, and refuses foreign staff_id", async () => {
  const { db, storeA, staffA, staffB } = await openAtomicSavesDb();
  try {
    // Normal save
    await db.query(
      `SELECT public.replace_booking_staff_overrides_atomic($1, $2, $3::jsonb)`,
      [
        storeA,
        staffA,
        JSON.stringify([
          { override_date: "2026-07-10", kind: "day_off", note: "Annual leave" },
          { override_date: "2026-07-12", kind: "extra_hours", start_minute: 600, end_minute: 900, note: "Sunday cover" },
        ]),
      ]
    );
    const initial = await db.query(
      `SELECT kind, note FROM public.booking_staff_overrides WHERE staff_id = $1 ORDER BY override_date`,
      [staffA]
    );
    assert.deepEqual(initial.rows, [
      { kind: "day_off", note: "Annual leave" },
      { kind: "extra_hours", note: "Sunday cover" },
    ]);

    // Refused insert (extra_hours with end <= start violates booking_staff_overrides_valid) leaves old rows unchanged
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_staff_overrides_atomic($1, $2, $3::jsonb)`, [
          storeA,
          staffA,
          JSON.stringify([
            { override_date: "2026-07-15", kind: "extra_hours", start_minute: 900, end_minute: 600, note: "Bad" },
          ]),
        ]),
      /booking_staff_overrides_valid|check constraint/i
    );
    const afterFail = await db.query(
      `SELECT kind, note FROM public.booking_staff_overrides WHERE staff_id = $1 ORDER BY override_date`,
      [staffA]
    );
    assert.deepEqual(afterFail.rows, [
      { kind: "day_off", note: "Annual leave" },
      { kind: "extra_hours", note: "Sunday cover" },
    ]);

    // Another store's staff_id is refused
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_staff_overrides_atomic($1, $2, $3::jsonb)`, [
          storeA,
          staffB,
          JSON.stringify([{ override_date: "2026-07-20", kind: "day_off", note: "Cross-store" }]),
        ]),
      /STAFF_NOT_FOUND/
    );
  } finally {
    await db.close();
  }
});

test("atomic save #5: booking_business_closures replaces normally, rolls back on duplicate date, and refuses unknown store_id", async () => {
  const { db, storeA } = await openAtomicSavesDb();
  try {
    // Normal save
    await db.query(
      `SELECT public.replace_booking_business_closures_atomic($1, $2::jsonb)`,
      [
        storeA,
        JSON.stringify([{ closure_date: "2026-12-25", reason: "Christmas Day" }]),
      ]
    );
    const initial = await db.query(
      `SELECT reason FROM public.booking_business_closures WHERE store_id = $1`,
      [storeA]
    );
    assert.deepEqual(initial.rows, [{ reason: "Christmas Day" }]);

    // Refused insert (duplicate closure_date violates UNIQUE) leaves old rows unchanged
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_business_closures_atomic($1, $2::jsonb)`, [
          storeA,
          JSON.stringify([
            { closure_date: "2026-12-26", reason: "Boxing Day 1" },
            { closure_date: "2026-12-26", reason: "Boxing Day 2" },
          ]),
        ]),
      /unique constraint|duplicate key/i
    );
    const afterFail = await db.query(
      `SELECT reason FROM public.booking_business_closures WHERE store_id = $1`,
      [storeA]
    );
    assert.deepEqual(afterFail.rows, [{ reason: "Christmas Day" }]);

    // Unknown/other store_id is refused
    await assert.rejects(
      () =>
        db.query(`SELECT public.replace_booking_business_closures_atomic($1, $2::jsonb)`, [
          crypto.randomUUID(),
          JSON.stringify([{ closure_date: "2026-12-31", reason: "NYE" }]),
        ]),
      /STORE_NOT_FOUND/
    );
  } finally {
    await db.close();
  }
});
