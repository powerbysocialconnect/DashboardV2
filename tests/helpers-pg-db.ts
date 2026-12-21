/**
 * The real database rules in a local throwaway Postgres (PGlite), behind the small part of the Supabase client the
 * code uses. Runs as service_role, so a missing grant or a misspelt column fails the test like it would live.
 */
import fs from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openMigratedDb } from "../scripts/pglite-db.mjs";

 
type Row = Record<string, any>;
const DIR = "supabase/migrations/";

export async function pgDb(migration: string, alsoApply: string[] = []) {
  const db = await openMigratedDb(DIR + migration);
  for (const file of alsoApply) await db.exec(fs.readFileSync(DIR + file, "utf8"));

  // Live, the service key's token says so in every request, and the triggers that protect columns look at it.
  await db.exec("SELECT set_config('request.jwt.claim.role', 'service_role', false)");

  /** Direct SQL as the database owner, for setting up and looking inside. */
  const sql = async (text: string, params: unknown[] = []): Promise<Row[]> => {
    const { rows } = await db.query(
      /^\s*select/i.test(text) ? `SELECT row_to_json(t) AS r FROM (${text}) t` : text,
      params as any[]
    );
    return (rows as Row[]).map((r) => (r.r === undefined ? r : r.r));
  };

  const asService = async (text: string, params: unknown[]) =>
    db.transaction(async (tx: any) => {
      await tx.exec("SET LOCAL ROLE service_role");
      return (await tx.query(text, params)).rows as Row[];
    });

  const from = (table: string) => {
    const params: unknown[] = [];
    const where: string[] = [];
    const orderBy: string[] = [];
    let columns = "*";
    let op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
    let payload: Row = {};
    let conflict = "id";
    let window = "";
    const p = (v: unknown) => `$${params.push(v)}`;
    const name = (c: string) => `"${c}"`;
    const compare = (sign: string) => (c: string, v: unknown) => (where.push(`t.${name(c)} ${sign} ${p(v)}`), q);
    const q: any = {
      select: (c = "*") => ((columns = c.includes("(") ? "*" : c), q),
      eq: compare("="),
      neq: compare("<>"),
      lt: compare("<"),
      lte: compare("<="),
      gt: compare(">"),
      gte: compare(">="),
      like: compare("LIKE"),
      is: (c: string, v: unknown) => (where.push(`t.${name(c)} IS ${v === null ? "NULL" : String(v)}`), q),
      not: (c: string, how: string, v: unknown) => {
        if (how !== "is" || v !== null) throw new Error("helpers-pg-db: only not(is, null)");
        where.push(`t.${name(c)} IS NOT NULL`);
        return q;
      },
      or: (text: string) => {
        const parts = text.split(",").map((s) => /^(\w+)\.is\.null$/.exec(s)?.[1]);
        if (parts.some((s) => !s)) throw new Error("helpers-pg-db: only or(x.is.null)");
        where.push(`(${parts.map((c) => `t.${name(c!)} IS NULL`).join(" OR ")})`);
        return q;
      },
      in: (c: string, v: unknown[]) => (
        where.push(`t.${name(c)}::text IN (SELECT jsonb_array_elements_text(${p(JSON.stringify(v))}::text::jsonb))`), q
      ),
      contains: (c: string, v: unknown) => (where.push(`t.${name(c)} @> ${p(JSON.stringify(v))}::text::jsonb`), q),
      order: (c: string, o: { ascending?: boolean } = {}) => (
        orderBy.push(`t.${name(c)} ${o.ascending === false ? "DESC" : "ASC"}`), q
      ),
      limit: (n: number) => ((window = ` LIMIT ${n}`), q),
      range: (a: number, b: number) => ((window = ` LIMIT ${b - a + 1} OFFSET ${a}`), q),
      insert: (r: Row) => ((op = "insert"), (payload = r), q),
      update: (r: Row) => ((op = "update"), (payload = r), q),
      upsert: (r: Row, o: { onConflict?: string } = {}) => (
        (op = "upsert"), (payload = r), (conflict = o.onConflict ?? "id"), q
      ),
      delete: () => ((op = "delete"), q),
      maybeSingle: () => run("maybe"),
      single: () => run("one"),
      then: (res: any, rej: any) => run("many").then(res, rej),
    };
    const run = async (want: "many" | "maybe" | "one") => {
      const target = `public.${name(table)}`;
      const keys = Object.keys(payload).filter((k) => payload[k] !== undefined);
      const cols = keys.map(name).join(", ");
      const filter = where.length ? ` WHERE ${where.join(" AND ")}` : "";
      const record = () => `jsonb_populate_record(NULL::${target}, ${p(JSON.stringify(payload))}::text::jsonb)`;
      let text: string;
      if (op === "select") {
        const order = orderBy.length ? ` ORDER BY ${orderBy.join(", ")}` : "";
        text = `SELECT ${columns} FROM ${target} t${filter}${order}${window}`;
      } else if (op === "delete") {
        text = `DELETE FROM ${target} t${filter} RETURNING t.*`;
      } else if (op === "update") {
        text = `UPDATE ${target} t SET (${cols}) = ROW(${keys.map((k) => `v.${name(k)}`).join(", ")}) FROM ${record()} v${filter} RETURNING t.*`;
      } else {
        const again = op === "upsert" ? ` ON CONFLICT (${conflict}) DO UPDATE SET ${keys.map((k) => `${name(k)} = EXCLUDED.${name(k)}`).join(", ")}` : "";
        text = `INSERT INTO ${target} (${cols}) SELECT ${cols} FROM ${record()}${again} RETURNING *`;
      }
      try {
        const rows =
          op === "select"
            ? (await asService(`SELECT row_to_json(x) AS r FROM (${text}) x`, params)).map((r) => r.r)
            : (await asService(`WITH x AS (${text}) SELECT row_to_json(x) AS r FROM x`, params)).map((r) => r.r);
        if (want === "many") return { data: rows, error: null };
        if (rows.length > 1 || (want === "one" && rows.length === 0)) {
          return { data: null, error: { code: "PGRST116", message: `${rows.length} rows` } };
        }
        return { data: rows[0] ?? null, error: null };
      } catch (err) {
        return { data: null, error: { code: (err as any).code, message: `${table}: ${(err as Error).message}` } };
      }
    };
    return q;
  };

  const rpc = async (fn: string, args: Row) => {
    const keys = Object.keys(args).filter((k) => args[k] !== undefined);
    try {
      const rows = await asService(
        `SELECT to_jsonb(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})) AS r`,
        keys.map((k) => args[k])
      );
      return { data: rows[0]?.r ?? null, error: null };
    } catch (err) {
      return { data: null, error: { code: (err as any).code, message: (err as Error).message } };
    }
  };

  const files = new Map<string, Buffer>();
  const storage = {
    from: () => ({
      upload: async (path: string, data: Buffer) => (files.set(path, data), { data: { path }, error: null }),
      createSignedUrls: async (paths: string[], seconds: number) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://files.test/${path}?for=${seconds}` })),
        error: null,
      }),
      remove: async (paths: string[]) => (paths.forEach((x) => files.delete(x)), { data: [], error: null }),
    }),
  };
  const auth = {
    admin: {
      getUserById: async (id: string) => ({
        data: { user: (await sql("SELECT id, email FROM auth.users WHERE id = $1", [id]))[0] ?? null },
        error: null,
      }),
      deleteUser: async (id: string) => (await sql("DELETE FROM auth.users WHERE id = $1", [id]), { data: {}, error: null }),
    },
  };
  return { admin: { from, rpc, storage, auth } as unknown as SupabaseClient, sql, files, close: () => db.close() };
}
