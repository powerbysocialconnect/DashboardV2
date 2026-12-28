/** A throwaway local Postgres (PGlite) with the live baseline and one migration applied. Never touches a real database. */
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
import path from "node:path";

const prelude = `
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN SUPERUSER; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN CREATE ROLE authenticator NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'dashboard_user') THEN CREATE ROLE dashboard_user NOLOGIN; END IF;
  END $$;

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE SCHEMA IF NOT EXISTS extensions;

  CREATE TABLE IF NOT EXISTS auth.users (
    instance_id uuid,
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aud text,
    role text,
    email text,
    encrypted_password text,
    email_confirmed_at timestamptz,
    raw_app_meta_data jsonb DEFAULT '{}'::jsonb,
    raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    confirmation_token text,
    recovery_token text,
    email_change_token_new text,
    email_change text
  );

  CREATE TABLE IF NOT EXISTS auth.identities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid,
    identity_data jsonb,
    provider text,
    provider_id text,
    last_sign_in_at timestamptz,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
  );

  CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
  LANGUAGE sql STABLE AS $$
    SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  $$;

  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$
    SELECT NULLIF(
      COALESCE(
        NULLIF(current_setting('request.jwt.claim.sub', true), ''),
        auth.jwt()->>'sub'
      ),
      ''
    )::uuid;
  $$;

  CREATE OR REPLACE FUNCTION auth.role() RETURNS text
  LANGUAGE sql STABLE AS $$
    SELECT COALESCE(
      NULLIF(current_setting('request.jwt.claim.role', true), ''),
      NULLIF(auth.jwt()->>'role', ''),
      current_user::text
    );
  $$;

  CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );

  CREATE TABLE IF NOT EXISTS storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text,
    name text,
    owner uuid
  );

  CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[]
  LANGUAGE sql IMMUTABLE AS $$
    SELECT string_to_array(name, '/');
  $$;

  CREATE OR REPLACE FUNCTION public.uuid_generate_v4() RETURNS uuid
  LANGUAGE sql VOLATILE AS $$
    SELECT gen_random_uuid();
  $$;

  CREATE OR REPLACE FUNCTION extensions.uuid_generate_v4() RETURNS uuid
  LANGUAGE sql VOLATILE AS $$
    SELECT gen_random_uuid();
  $$;

  CREATE OR REPLACE FUNCTION extensions.gen_random_bytes(n integer) RETURNS bytea
  LANGUAGE sql VOLATILE AS $$
    SELECT substring(decode(md5(gen_random_uuid()::text || clock_timestamp()::text), 'hex') from 1 for GREATEST(1, LEAST(n, 16)));
  $$;

  CREATE OR REPLACE FUNCTION extensions.gen_salt(type text) RETURNS text
  LANGUAGE sql VOLATILE AS $$
    SELECT '$2a$06$' || substr(md5(gen_random_uuid()::text), 1, 22);
  $$;

  CREATE OR REPLACE FUNCTION extensions.crypt(password text, salt text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
    SELECT salt || md5(password || salt);
  $$;

  CREATE OR REPLACE FUNCTION extensions.digest(data text, type text) RETURNS bytea
  LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN type = 'sha256' THEN sha256(convert_to(data, 'UTF8')) END;
  $$;

  GRANT USAGE ON SCHEMA public, auth, storage, extensions TO anon, authenticated, service_role;
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth, storage, extensions TO anon, authenticated, service_role;

  -- The real project grants every new public function to anon and authenticated by default.
  -- Create those defaults first so a migration that forgets to revoke them is caught.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
`;

export async function openMigratedDb(migrationPath, log = () => {}) {
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await migrate(db, migrationPath, log);
    return db;
  } catch (err) {
    await db.close();
    throw err;
  }
}

async function migrate(db, migrationPath, log) {
  const baselinePath = path.resolve(process.cwd(), "supabase/migrations/00000000000000_baseline.sql");
  await db.exec(prelude);

  if (fs.existsSync(baselinePath)) {
    const baselineSql = fs
      .readFileSync(baselinePath, "utf8")
      .replace(/^CREATE SCHEMA public;$/gm, "CREATE SCHEMA IF NOT EXISTS public;")
      // PGlite runs as a single postgres role; skip postgres-specific ALTER DEFAULT PRIVILEGES for supabase_admin
      .replace(/^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin.*$/gm, "");
    await db.exec(baselineSql);
    await db.exec("SET search_path TO public, auth, storage, extensions; SET row_security = on;");
    log("[db:dryrun] Baseline applied.");
  }

  const migrationSql = fs.readFileSync(migrationPath, "utf8");
  // "-- Needs: <file>.sql" in the header: an earlier migration that the baseline does not hold yet.
  for (const [, file] of migrationSql.matchAll(/^-- Needs: (\S+\.sql)\s*$/gm)) {
    await db.exec(fs.readFileSync(path.join(path.dirname(migrationPath), path.basename(file)), "utf8"));
    log(`[db:dryrun] Applied first: ${path.basename(file)}`);
  }
  await db.exec(migrationSql);
  log(`[db:dryrun] Migration applied: ${path.relative(process.cwd(), migrationPath)}`);
}
