import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("publication guards protect server-owned fields without changing existing stores", async () => {
  const { PGlite } = await import(process.env.PGLITE_MODULE ?? "@electric-sql/pglite");
  const db = new PGlite();
  const runAs = (role) => db.query("select set_config('test.role', $1, false)", [role]);
  const noPermission = (error) => error.code === "42501";
  try {
    await db.exec(`
      create schema auth;
      create function auth.role() returns text language sql as
        $$select current_setting('test.role', true)$$;
      create function auth.uid() returns uuid language sql as
        $$select '00000000-0000-4000-8000-000000000111'::uuid$$;
      create function public.is_admin() returns boolean language sql as
        $$select current_setting('test.role', true) = 'fixture_admin'$$;
      create table stores (id text primary key, name text, access_mode text default 'public',
        storefront_password_version int default 0, storefront_password_set_at timestamptz);
      create table vision_forms (id text primary key, user_id uuid, subdomain text,
        is_published boolean, is_launched boolean, launched_at timestamptz, name text);
      insert into stores (id, name) values ('existing', 'Existing store');
    `);
    const migration = await readFile(new URL("../sql/migrations/20261206_storefront_publication_guards.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration);
    await runAs("authenticated");
    await db.exec(`
      insert into stores values ('new', 'New store', 'public', 7, now());
      update stores set name = 'Ordinary edit' where id = 'existing';
      insert into vision_forms (id, subdomain, is_published, is_launched, launched_at)
        values ('new', 'reserved-site', true, true, now());
      update vision_forms set name = 'Ordinary edit' where id = 'new';
    `);
    assert.deepEqual((await db.query("select * from stores order by id")).rows, [
      { id: "existing", name: "Ordinary edit", access_mode: "public", storefront_password_version: 0, storefront_password_set_at: null },
      { id: "new", name: "New store", access_mode: "password", storefront_password_version: 0, storefront_password_set_at: null },
    ]);
    assert.deepEqual((await db.query("select is_published, is_launched, launched_at, name from vision_forms")).rows, [
      { is_published: false, is_launched: false, launched_at: null, name: "Ordinary edit" },
    ]);
    await db.exec("update stores set access_mode = 'public' where id = 'new'");
    assert.deepEqual((await db.query("select access_mode, storefront_password_version from stores where id = 'new'")).rows, [
      { access_mode: "public", storefront_password_version: 1 },
    ]);
    await db.exec("update stores set access_mode = 'password' where id = 'new'");
    assert.deepEqual((await db.query("select access_mode, storefront_password_version from stores where id = 'new'")).rows, [
      { access_mode: "password", storefront_password_version: 2 },
    ]);
    for (const field of ["storefront_password_version = 7", "storefront_password_set_at = now()"]) {
      await assert.rejects(db.exec(`update stores set ${field} where id = 'new'`), noPermission);
    }
    for (const field of ["is_published = true", "is_launched = true", "launched_at = now()"]) {
      await assert.rejects(db.exec(`update vision_forms set ${field} where id = 'new'`), noPermission);
    }
    await runAs("service_role");
    await db.exec("update stores set access_mode = 'public'; update vision_forms set is_published = true");
    await runAs("fixture_admin");
    await db.exec("update stores set storefront_password_version = 3; update vision_forms set is_launched = true");
    await runAs("authenticated");
    await assert.rejects(db.exec("update vision_forms set subdomain = 'different'"), noPermission);
    assert.deepEqual((await db.query("select access_mode, storefront_password_version from stores where id = 'new'")).rows, [
      { access_mode: "public", storefront_password_version: 3 },
    ]);
    assert.deepEqual((await db.query("select is_published, is_launched from vision_forms")).rows, [
      { is_published: true, is_launched: true },
    ]);
  } finally {
    await db.close();
  }
});
