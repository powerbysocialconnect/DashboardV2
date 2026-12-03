import assert from "node:assert/strict";

const {
  MessageLimitError,
  MessageValidationError,
  assertThreadAccess,
  getLondonMonthWindow,
  getThreadUsage,
  normalizeMessagePlanKey,
  postMessage,
} = await import(new URL("../lib/messages/projectNotes.ts", import.meta.url).href);

function createMockSupabase(
  initialRows: any[] = [],
  opts?: { stores?: any[]; visionForms?: any[] }
) {
  const rows = [...initialRows];
  const tables: Record<string, any[]> = {
    project_notes: rows,
    stores: opts?.stores || [],
    vision_forms: opts?.visionForms || [],
  };

  return {
    rows,
    from(table: string) {
      const targetRows = tables[table];
      assert.ok(Array.isArray(targetRows), `Unexpected table ${table}`);
      const filters: Array<(r: any) => boolean> = [];
      let orderAsc = true;
      let mode: "select" | "insert" | "update" = "select";
      let insertPayload: any = null;
      let updatePayload: any = null;

      const chain: any = {
        select() {
          return chain;
        },
        order(_col: string, opts?: { ascending?: boolean }) {
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        eq(col: string, val: any) {
          filters.push((r) => r[col] === val);
          return chain;
        },
        gte(col: string, val: string) {
          filters.push((r) => String(r[col] || "") >= val);
          return chain;
        },
        or(expr: string) {
          const parts = expr.split(",").map((p) => {
            const [col, op, val] = p.split(".");
            return { col, op, val };
          });
          filters.push((r) =>
            parts.some((p) => p.op === "eq" && String(r[p.col] || "") === p.val)
          );
          return chain;
        },
        insert(payload: any) {
          mode = "insert";
          insertPayload = payload;
          return chain;
        },
        update(payload: any) {
          mode = "update";
          updatePayload = payload;
          return chain;
        },
        async maybeSingle() {
          const matched = targetRows.filter((r) => filters.every((fn) => fn(r)));
          return { data: matched[0] || null, error: null };
        },
        async single() {
          if (mode === "insert") {
            const created = {
              id: `note-${rows.length + 1}`,
              created_at: insertPayload.created_at || new Date().toISOString(),
              ...insertPayload,
            };
            rows.push(created);
            return { data: created, error: null };
          }
          return { data: null, error: null };
        },
        then(resolve: any) {
          if (mode === "update") {
            for (const r of targetRows) {
              if (filters.every((fn) => fn(r))) {
                Object.assign(r, updatePayload);
              }
            }
            return Promise.resolve({ data: null, error: null }).then(resolve);
          }
          const matched = targetRows.filter((r) => filters.every((fn) => fn(r)));
          matched.sort((a, b) =>
            orderAsc
              ? String(a.created_at || "").localeCompare(String(b.created_at || ""))
              : String(b.created_at || "").localeCompare(String(a.created_at || ""))
          );
          return Promise.resolve({ data: matched, error: null }).then(resolve);
        },
      };

      return chain;
    },
  } as any;
}

async function runTests() {
  const jan15 = new Date("2026-01-15T12:00:00Z");
  const feb01 = new Date("2026-02-01T00:05:00Z");

  // 1. Messages 1..10 on launch succeed; 11th is rejected
  const db1 = createMockSupabase();
  for (let i = 1; i <= 10; i++) {
    await postMessage(db1, {
      storeId: "store-1",
      senderId: "user-1",
      senderRole: "customer",
      message: `Message ${i}`,
      planName: "launch",
      now: jan15,
    });
  }

  let rejected11 = false;
  try {
    await postMessage(db1, {
      storeId: "store-1",
      senderId: "user-1",
      senderRole: "customer",
      message: "Message 11",
      planName: "launch",
      now: jan15,
    });
  } catch (err: any) {
    assert.ok(err instanceof MessageLimitError);
    assert.equal(err.code, "message_limit");
    assert.equal(err.used, 10);
    assert.equal(err.limit, 10);
    rejected11 = true;
  }
  assert.equal(rejected11, true, "11th message on launch must be rejected");

  // 2. Urgent message at the limit is allowed (up to 3/month)
  for (let u = 1; u <= 3; u++) {
    const res = await postMessage(db1, {
      storeId: "store-1",
      senderId: "user-1",
      senderRole: "customer",
      message: `Urgent ${u}`,
      isUrgent: true,
      planName: "launch",
      now: jan15,
    });
    assert.equal(res.note.is_urgent, true);
  }
  let rejectedUrgent4 = false;
  try {
    await postMessage(db1, {
      storeId: "store-1",
      senderId: "user-1",
      senderRole: "customer",
      message: "Urgent 4",
      isUrgent: true,
      planName: "launch",
      now: jan15,
    });
  } catch (err: any) {
    assert.ok(err instanceof MessageLimitError);
    assert.equal(err.code, "urgent_limit");
    rejectedUrgent4 = true;
  }
  assert.equal(rejectedUrgent4, true, "4th urgent message must be rejected");

  // 3. Admin reply at the limit is always allowed
  const adminReply = await postMessage(db1, {
    storeId: "store-1",
    senderId: "admin-1",
    senderRole: "admin",
    message: "We are on it!",
    planName: "launch",
    now: jan15,
  });
  assert.equal(adminReply.note.sender_role, "admin");

  // 4. Reset on the 1st of next month (Feb 1)
  // Backdate Jan rows so they are before Feb 1
  for (const r of db1.rows) {
    r.created_at = "2026-01-15T12:00:00.000Z";
  }
  const febWindow = getLondonMonthWindow(feb01);
  assert.equal(febWindow.monthStartIso, "2026-02-01T00:00:00.000Z");
  const febUsage = await getThreadUsage(db1, {
    storeId: "store-1",
    planName: "launch",
    now: feb01,
  });
  assert.equal(febUsage.used, 0);
  assert.equal(febUsage.atLimit, false);

  await postMessage(db1, {
    storeId: "store-1",
    senderId: "user-1",
    senderRole: "customer",
    message: "Fresh month message",
    planName: "launch",
    now: feb01,
  });

  // 5. Pro plan is never limited
  const db2 = createMockSupabase();
  for (let i = 1; i <= 120; i++) {
    await postMessage(db2, {
      storeId: "store-pro",
      senderId: "user-pro",
      senderRole: "customer",
      message: `Pro ${i}`,
      planName: "pro",
      now: jan15,
    });
  }
  const proUsage = await getThreadUsage(db2, {
    storeId: "store-pro",
    planName: "pro",
    now: jan15,
  });
  assert.equal(proUsage.limit, null);
  assert.equal(proUsage.atLimit, false);

  // 6. Cross-tenant assertThreadAccess must verify both storeId and visionFormId when both are provided
  const dbAccess = createMockSupabase([], {
    stores: [{ id: "store-own", owner_id: "user-1" }],
    visionForms: [
      { id: "vf-own", user_id: "user-1" },
      { id: "vf-victim", user_id: "user-2" },
    ],
  });
  const crossTenant = await assertThreadAccess(dbAccess, "user-1", false, {
    storeId: "store-own",
    visionFormId: "vf-victim",
  });
  assert.equal(crossTenant.allowed, false);
  assert.equal(crossTenant.status, 403);

  const ownBoth = await assertThreadAccess(dbAccess, "user-1", false, {
    storeId: "store-own",
    visionFormId: "vf-own",
  });
  assert.equal(ownBoth.allowed, true);

  // 7. Attachment URL validation
  let rejectedBadUrl = false;
  try {
    await postMessage(db2, {
      storeId: "store-pro",
      senderId: "user-pro",
      senderRole: "customer",
      message: "Bad attachment",
      attachmentUrl: "https://evil.example/payload.png",
      planName: "pro",
      now: jan15,
    });
  } catch (err: any) {
    assert.ok(err instanceof MessageValidationError);
    assert.equal(err.status, 400);
    rejectedBadUrl = true;
  }
  assert.equal(rejectedBadUrl, true);

  const validAtt = await postMessage(db2, {
    storeId: "store-pro",
    senderId: "user-pro",
    senderRole: "customer",
    message: "Valid attachment",
    attachmentUrl: "https://xyzproject.supabase.co/storage/v1/object/public/store-images/store-pro/messages/a.png",
    planName: "pro",
    now: jan15,
  });
  assert.ok(validAtt.note.attachment_url?.includes("/store-images/"));

  // 8. normalizeMessagePlanKey exact matching before substring
  assert.equal(normalizeMessagePlanKey("provisional"), "starter");
  assert.equal(normalizeMessagePlanKey("pro"), "pro");
  assert.equal(normalizeMessagePlanKey("Pro Plan"), "pro");

  console.log("All projectNotes unit tests passed (8/8).");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
