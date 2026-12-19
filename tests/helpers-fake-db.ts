import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, any>;

/** A small in-memory Supabase: filters, upsert, update, delete, and the select after a write. */
export function fakeDb(tables: Record<string, Row[]>) {
  const calls: { table: string; op: string; payload?: unknown }[] = [];
  const from = (name: string) => {
    tables[name] ??= [];
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "update" | "delete" | "upsert" = "select";
    let payload: any;
    let opts: any = {};
    const q: any = {
      select: () => q,
      eq: (k: string, v: any) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: any) => (filters.push((r) => r[k] !== v), q),
      is: (k: string, v: any) => (filters.push((r) => (r[k] ?? null) === v), q),
      in: (k: string, v: any[]) => (filters.push((r) => v.includes(r[k])), q),
      order: () => q,
      limit: () => q,
      update: (p: Row) => ((op = "update"), (payload = p), q),
      delete: () => ((op = "delete"), q),
      upsert: (p: Row, o: any = {}) => ((op = "upsert"), (payload = p), (opts = o), q),
      maybeSingle: async () => run(true),
      single: async () => run(true),
      then: (res: any, rej: any) => run(false).then(res, rej),
    };
    const run = async (single: boolean) => {
      calls.push({ table: name, op, payload });
      const rows = tables[name];
      if (op === "upsert") {
        const keys = String(opts.onConflict ?? "id").split(",");
        const inserted: Row[] = [];
        for (const item of (Array.isArray(payload) ? payload : [payload]) as Row[]) {
          const found = rows.find((r) => keys.every((k) => r[k] === item[k]));
          if (found) {
            if (!opts.ignoreDuplicates) (Object.assign(found, item), inserted.push(found));
          } else {
            const row = { id: `${name}-${rows.length + 1}`, ...item };
            rows.push(row);
            inserted.push(row);
          }
        }
        return { data: inserted.map((r) => ({ id: r.id })), error: null };
      }
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === "update") {
        hit.forEach((r) => Object.assign(r, payload));
        return { data: hit.map((r) => ({ id: r.id })), error: null };
      }
      if (op === "delete") {
        tables[name] = rows.filter((r) => !hit.includes(r));
        return { data: hit.map((r) => ({ id: r.id })), error: null };
      }
      return { data: single ? hit[0] ?? null : hit, error: null };
    };
    return q;
  };
  return { admin: { from } as unknown as SupabaseClient, tables, calls };
}
