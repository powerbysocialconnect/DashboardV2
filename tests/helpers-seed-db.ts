/**
 * An in-memory database for the demo seeder: saves its rows, keeps existing ones on a conflict as Postgres does,
 * and hands a product back with its options and variants, in the shape the editors load.
 */
import { randomUUID } from "node:crypto";
import { seedThemeDemoContent } from "../lib/themes/seedDemoContent";

type Row = Record<string, any>;

export const SEED_STORE = "11111111-1111-4111-8111-111111111111";

export function seedDb(preset: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = structuredClone(preset);
  const writes: Array<{ table: string; op: string; body: any; filters: Array<[string, unknown]> }> = [];
  const nested = (row: Row): Row => {
    const values = tables.product_option_values ?? [];
    return {
      ...row,
      product_option_groups: (tables.product_option_groups ?? [])
        .filter((g) => g.product_id === row.id)
        .map((g) => ({ ...g, product_option_values: values.filter((v) => v.option_group_id === g.id) })),
      product_variants: (tables.product_variants ?? [])
        .filter((v) => v.product_id === row.id)
        .map((v) => ({
          ...v,
          product_variant_options: (tables.product_variant_options ?? [])
            .filter((l) => l.variant_id === v.id)
            .map((l) => ({ ...l, product_option_values: values.find((x) => x.id === l.option_value_id) })),
        })),
    };
  };
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const filters: Array<[string, unknown]> = [];
    let op = "select";
    let body: any;
    let conflict: { onConflict?: string; ignoreDuplicates?: boolean } = {};
    let done: any = null;
    const run = () => {
      if (done) return done;
      if (op !== "select") writes.push({ table, op, body, filters });
      const hit = rows.filter((r) => filters.every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v)));
      let data: Row[] = hit;
      if (op === "update") hit.forEach((r) => Object.assign(r, structuredClone(body)));
      if (op === "delete") hit.forEach((r) => rows.splice(rows.indexOf(r), 1));
      if (op === "insert" || op === "upsert") {
        data = [];
        const keys = op === "upsert" ? (conflict.onConflict ?? "id").split(",") : [];
        for (const raw of [body].flat()) {
          const same = keys.length ? rows.find((r) => keys.every((k) => r[k] != null && r[k] === raw[k])) : undefined;
          if (same && conflict.ignoreDuplicates) continue;
          const row = same ? Object.assign(same, structuredClone(raw)) : { id: randomUUID(), ...structuredClone(raw) };
          if (!same) rows.push(row);
          data.push(row);
        }
      }
      return (done = { data: table === "products" ? data.map(nested) : data, count: data.length, error: null });
    };
    const chain: any = {
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      insert: (v: any) => ((op = "insert"), (body = v), chain),
      upsert: (v: any, o: any) => ((op = "upsert"), (body = v), (conflict = o ?? {}), chain),
      update: (v: any) => ((op = "update"), (body = v), chain),
      delete: () => ((op = "delete"), chain),
      eq: (k: string, v: unknown) => (filters.push([k, v]), chain),
      in: (k: string, v: unknown[]) => (filters.push([k, v]), chain),
      single: async () => ({ ...run(), data: run().data[0] ?? null }),
      maybeSingle: async () => ({ ...run(), data: run().data[0] ?? null }),
      then: (ok: any, bad: any) => Promise.resolve().then(run).then(ok, bad),
    };
    return chain;
  };
  const rpc = async (fn: string, args: Row) => (writes.push({ table: `rpc:${fn}`, op: "rpc", body: args, filters: [] }), { data: null, error: null });
  return { admin: { from, rpc } as any, tables, writes, products: () => (tables.products ?? []).map(nested) };
}

/** A new store with this theme's real demo content. */
export async function seededStore(code: string, preset: Record<string, Row[]> = {}, mode: "create" | "switch" = "create") {
  const db = seedDb(preset);
  const result = await seedThemeDemoContent(db.admin, SEED_STORE, code, { mode });
  return { ...db, result };
}
