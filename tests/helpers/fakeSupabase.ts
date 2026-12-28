/** A small in-memory stand-in for the Supabase client, enough for the route tests that import it. */
export type FakeDb = Record<string, Array<Record<string, any>>>;

/** `maxRows` mimics the server cap on one read (Supabase: 1000). */
export function fakeSupabase(db: FakeDb, { maxRows }: { maxRows?: number } = {}) {
  return {
    from(table: string) {
      const filters: Array<(row: any) => boolean> = [];
      let single = false;
      let write: { kind: "insert" | "update" | "delete"; value?: any } | null = null;
      let range: [number, number] | null = null;
      let counting = false;
      const run = () => {
        const rows = (db[table] ||= []);
        if (write?.kind === "insert") {
          const added = (Array.isArray(write.value) ? write.value : [write.value]).map((value, i) => ({
            id: `${table}-${rows.length + i + 1}`,
            created_at: new Date().toISOString(),
            ...value,
          }));
          rows.push(...added);
          return { data: single ? added[0] : added, error: null };
        }
        let found = rows.filter((row) => filters.every((fn) => fn(row)));
        if (write?.kind === "update") for (const row of found) Object.assign(row, write.value);
        if (write?.kind === "delete") db[table] = rows.filter((row) => !found.includes(row));
        if (range) found = found.slice(range[0], range[1] + 1);
        if (counting) return { data: null, count: found.length, error: null };
        if (maxRows) found = found.slice(0, maxRows);
        return { data: single ? (found[0] ?? null) : found, error: null };
      };
      const where = (fn: (row: any) => boolean) => {
        filters.push(fn);
        return builder;
      };
      const builder: any = {
        select: (_columns?: string, options?: { head?: boolean }) => {
          counting = Boolean(options?.head);
          return builder;
        },
        eq: (col: string, value: unknown) => where((r) => col.includes(".") || r[col] === value),
        neq: (col: string, value: unknown) => where((r) => r[col] !== value),
        in: (col: string, values: unknown[]) => where((r) => values.includes(r[col])),
        is: (col: string, value: unknown) => where((r) => (r[col] ?? null) === value),
        gte: (col: string, value: string) => where((r) => r[col] === undefined || r[col] >= value),
        lte: (col: string, value: string) => where((r) => r[col] === undefined || r[col] <= value),
        gt: (col: string, value: string) => where((r) => r[col] === undefined || r[col] > value),
        lt: (col: string, value: string) => where((r) => r[col] === undefined || r[col] < value),
        not: () => builder,
        // Only `prefix%` patterns.
        like: (col: string, pattern: string) => where((r) => String(r[col] ?? "").startsWith(pattern.replace(/%$/, ""))),
        // Only the filters the routes under test use: "stalls and stores that were stalls" and the
        // flagged-or-held queue.
        or: (expression: string) => {
          if (expression === "lane.eq.stall,stall_upgrade.not.is.null") {
            return where((r) => r.lane === "stall" || (r.stall_upgrade ?? null) !== null);
          }
          if (expression.startsWith("auto_flagged.eq.true")) {
            return where((r) => Boolean(r.auto_flagged || r.stall_paused || r.stall_closed_at || r.payouts_frozen));
          }
          return builder;
        },
        order: () => builder,
        limit: () => builder,
        range: (from: number, to: number) => {
          range = [from, to];
          return builder;
        },
        insert: (value: unknown) => ((write = { kind: "insert", value }), builder),
        upsert: (value: unknown) => ((write = { kind: "insert", value }), builder),
        update: (value: unknown) => ((write = { kind: "update", value }), builder),
        delete: () => ((write = { kind: "delete" }), builder),
        single: () => ((single = true), builder),
        maybeSingle: () => ((single = true), builder),
        then: (resolve: any, reject: any) => Promise.resolve().then(run).then(resolve, reject),
      };
      return builder;
    },
    rpc: async () => ({ data: null, error: null }),
    auth: { admin: { getUserById: async () => ({ data: { user: null }, error: null }) } },
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${path}` } }),
      }),
    },
  };
}
