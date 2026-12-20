import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, any>;

/** A small in-memory Supabase: filters, upsert, update, delete, and the select after a write. */
export function fakeDb(
  tables: Record<string, Row[]>,
  extra: {
    /** Return true to make a write fail like a unique index (23505). */
    conflict?: (table: string, row: Row, others: Row[]) => boolean;
    users?: Record<string, string>;
  } = {}
) {
  const calls: { table: string; op: string; payload?: unknown }[] = [];
  const from = (name: string) => {
    tables[name] ??= [];
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "update" | "delete" | "upsert" | "insert" = "select";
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
      insert: (p: Row) => ((op = "insert"), (payload = p), q),
      upsert: (p: Row, o: any = {}) => ((op = "upsert"), (payload = p), (opts = o), q),
      maybeSingle: async () => run(true),
      single: async () => run(true),
      then: (res: any, rej: any) => run(false).then(res, rej),
    };
    const run = async (single: boolean) => {
      calls.push({ table: name, op, payload });
      const rows = tables[name];
      if (op === "insert") {
        const item = payload as Row;
        if (extra.conflict?.(name, item, rows)) return { data: null, error: { code: "23505" } };
        const row = { id: `${name}-${rows.length + 1}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...item };
        rows.push(row);
        return { data: single ? { id: row.id } : [{ id: row.id }], error: null };
      }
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
        const clash = hit.find((r) => extra.conflict?.(name, { ...r, ...payload }, rows.filter((o) => o !== r)));
        if (clash) return { data: null, error: { code: "23505" } };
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
  const auth = {
    admin: {
      getUserById: async (id: string) => ({ data: { user: extra.users?.[id] ? { id, email: extra.users[id] } : null }, error: null }),
    },
  };
  return { admin: { from, auth } as unknown as SupabaseClient, tables, calls };
}
