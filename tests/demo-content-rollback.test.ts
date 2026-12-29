/** The real sample-content migration and its real rollback, in a throwaway local Postgres. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { openMigratedDb } from "../scripts/pglite-db.mjs";

const NAME = "20261229000000_demo_content_flag.sql";
const read = (file: string) => fs.readFileSync(file, "utf8");
const ROLLBACK = read(`supabase/rollbacks/${NAME}`);
/** STEP 1 alone: the part to run just before the old code goes back. */
const STEP_1 = /DO \$\$[\s\S]*?END \$\$;/.exec(ROLLBACK)![0];

const [OWNER, STORE] = [randomUUID(), randomUUID()];
let db: any;
const rows = async (text: string, params: unknown[] = []) => (await db.query(text, params)).rows as Array<Record<string, any>>;
const add = async (name: string, isDemo: boolean) =>
  (await rows(
    "INSERT INTO products (store_id, name, price, stock, status, visibility, is_demo, demo_seed_key) VALUES ($1, $2, 20, 5, 'active', 'visible', $3, $4) RETURNING id",
    [STORE, name, isDemo, isDemo ? `core:prod:${name}` : null]
  ))[0].id as string;

before(async () => {
  db = await openMigratedDb("supabase/migrations/20261219180000_stalls_foundation.sql");
  // Columns from migrations this small test database skips; the store trigger reads them.
  await db.exec(`ALTER TABLE stores ${["gift_note", "gift_expiry_warned_at", "auto_flagged", "auto_flag_reason", "auto_flagged_at", "stall_paused", "stall_closed_at", "stall_closed_by", "stall_closed_reason", "payouts_frozen"].map((c) => `ADD COLUMN IF NOT EXISTS ${c} text`).join(", ")}, ADD COLUMN IF NOT EXISTS stall_upgrade jsonb`);
  for (const file of ["20261219190000_stalls_plans.sql", "20261220280000_stall_unlimited_items.sql"].map((f) => `supabase/migrations/${f}`).concat("sql/migrations/20261223_blog.sql", "sql/migrations/20261218_editor_menus_and_drafts.sql", `supabase/migrations/${NAME}`)) {
    await db.exec(read(file));
  }
  await rows("INSERT INTO auth.users (id, email) VALUES ($1, 'owner@shop.test')", [OWNER]);
  await rows("INSERT INTO profiles (id, email, full_name) VALUES ($1, 'owner@shop.test', 'Test') ON CONFLICT (id) DO NOTHING", [OWNER]);
  await rows("INSERT INTO stores (id, owner_id, name, subdomain, lane, current_plan_name) VALUES ($1, $2, 'Tees', 'tees', 'stall', 'stall-basic')", [STORE, OWNER]);
});
after(() => db?.close());

test("the rollback sits outside the migrations folder, so nothing can run it as a migration", () => {
  assert.deepEqual(fs.readdirSync("supabase/migrations").filter((f) => f.includes("rollback") && f.includes("demo_content")), []);
  assert.ok(fs.existsSync(`supabase/migrations/${NAME}`));
  assert.match(ROLLBACK.split("BEGIN;")[0], /old code back FIRST/);
});

test("the rollback removes or hides the samples first, and keeps every item of the owner", async () => {
  await add("Own mug", false);
  const claimed = await add("Edited sample", true);
  await rows("UPDATE products SET is_demo = false, demo_seed_key = NULL, name = 'My edited sample' WHERE id = $1", [claimed]);
  await add("Plain sample", true);
  const held = await add("Held sample", true);
  await rows("INSERT INTO product_variants (product_id, price, stock, active) VALUES ($1, 20, 5, true)", [held]);
  await db.exec("CREATE TABLE holds (product_id uuid REFERENCES products(id) ON DELETE RESTRICT)");
  await rows("INSERT INTO holds VALUES ($1)", [held]);

  const left = () => rows("SELECT name, status, visibility, active, stock FROM products ORDER BY name");
  const expected = [
    { name: "Held sample", status: "draft", visibility: "hidden", active: false, stock: 0 },
    { name: "My edited sample", status: "active", visibility: "visible", active: true, stock: 5 },
    { name: "Own mug", status: "active", visibility: "visible", active: true, stock: 5 },
  ];
  await db.exec(STEP_1);
  assert.deepEqual(await left(), expected);
  await db.exec(STEP_1);
  await db.exec(ROLLBACK);
  assert.deepEqual(await left(), expected, "the flag is gone and nothing became buyable");
  assert.deepEqual(await rows("SELECT stock, active FROM product_variants WHERE product_id = $1", [held]), [{ stock: 0, active: false }]);

  const flags = await rows(
    "SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name IN ('is_demo', 'demo_seed_key')"
  );
  assert.deepEqual(flags, []);
  // The old plan check works again.
  await rows("INSERT INTO products (store_id, name, price) VALUES ($1, 'After', 5)", [STORE]);
  assert.equal((await rows("SELECT current_products FROM get_store_entitlements($1)", [STORE]))[0].current_products, 4);
});
