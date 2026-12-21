import fs from "node:fs";
import path from "node:path";
import { openMigratedDb } from "./pglite-db.mjs";

const migrationArg = process.argv[2];
if (!migrationArg) {
  console.error("Usage: npm run db:dryrun -- <migration.sql>");
  process.exit(1);
}

const migrationPath = path.resolve(process.cwd(), migrationArg);
if (!fs.existsSync(migrationPath)) {
  console.error(`Migration file not found: ${migrationPath}`);
  process.exit(1);
}

const checksPath = migrationPath.replace(/\.sql$/, ".checks.sql");

let db;

try {
  db = await openMigratedDb(migrationPath, console.log);

  const seedPath = path.resolve(process.cwd(), "supabase/seed.sql");
  if (fs.existsSync(seedPath)) {
    await db.exec(fs.readFileSync(seedPath, "utf8"));
    console.log("[db:dryrun] Seed applied.");
  }

  if (fs.existsSync(checksPath)) {
    const checksSql = fs.readFileSync(checksPath, "utf8");
    await db.exec(checksSql, {
      onNotice: (n) => console.log(`[notice] ${n.message}`),
    });
    console.log(`[db:dryrun] Checks passed: ${path.relative(process.cwd(), checksPath)}`);
  } else {
    console.log("[db:dryrun] No .checks.sql file found for this migration.");
  }
} catch (err) {
  console.error("[db:dryrun] FAILED:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db?.close();
}
