import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import {
  formatSubscribersCsv,
  getSubscriberLimitForPlan,
  getSubscriberUsageState,
  type SubscriberCsvRow,
} from "@/lib/newsletter/limits";

const PAGE_SIZE = 25;

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const search = (request.nextUrl.searchParams.get("q") || "").trim();
    const format = request.nextUrl.searchParams.get("format");
    const pageRaw = Number(request.nextUrl.searchParams.get("page") || "0");
    const page = Number.isFinite(pageRaw) && pageRaw >= 0 ? Math.floor(pageRaw) : 0;

    // Resolve dynamic plan limit (admin override first, matching get_store_entitlements).
    let planLimit: number | null = getSubscriberLimitForPlan(access.store.current_plan_name);
    let totalSubscribers = 0;

    const { data: entRows, error: entErr } = await access.admin.rpc(
      "get_store_newsletter_entitlements",
      { p_store_id: storeId }
    );
    const ent = Array.isArray(entRows) ? entRows[0] : entRows;
    if (!entErr && ent) {
      planLimit = ent.max_subscribers ?? null;
      totalSubscribers = Number(ent.current_subscribers) || 0;
    } else {
      const { count } = await access.admin
        .from("newsletter_subscribers")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId);
      totalSubscribers = count ?? 0;
    }

    if (format === "csv") {
      const { data: allRows, error: csvErr } = await access.admin
        .from("newsletter_subscribers")
        .select("email, consented_at, source_page, consent_text")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false });

      if (csvErr) {
        return NextResponse.json({ error: "Could not export subscribers" }, { status: 500 });
      }

      const csv = formatSubscribersCsv((allRows ?? []) as SubscriberCsvRow[]);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="subscribers.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    let query = access.admin
      .from("newsletter_subscribers")
      .select("id, email, consent_text, consented_at, source_page, created_at", {
        count: "exact",
      })
      .eq("store_id", storeId)
      .order("created_at", { ascending: false });

    if (search) {
      query = query.ilike("email", `%${search}%`);
    }

    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data: rows, count: filteredCount, error: listErr } = await query.range(from, to);

    if (listErr) {
      return NextResponse.json({ error: "Could not load subscribers" }, { status: 500 });
    }

    return NextResponse.json({
      subscribers: rows ?? [],
      filteredCount: filteredCount ?? 0,
      page,
      pageSize: PAGE_SIZE,
      usage: getSubscriberUsageState(totalSubscribers, planLimit),
    });
  } catch {
    return NextResponse.json({ error: "Could not load subscribers" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(
      storeId,
      { area: "Subscribers", detail: "Removed a newsletter subscriber" },
      { allowCoOwner: true }
    );
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const subscriberId =
      request.nextUrl.searchParams.get("subscriberId") ||
      (await request.json().catch(() => ({})))?.subscriberId;

    if (typeof subscriberId !== "string" || !/^[0-9a-f-]{36}$/i.test(subscriberId)) {
      return NextResponse.json({ error: "Valid subscriberId is required" }, { status: 400 });
    }

    const { error } = await access.admin
      .from("newsletter_subscribers")
      .delete()
      .eq("id", subscriberId)
      .eq("store_id", storeId);

    if (error) {
      return NextResponse.json({ error: "Could not remove subscriber" }, { status: 500 });
    }

    return access.logSaved(NextResponse.json({ ok: true }));
  } catch {
    return NextResponse.json({ error: "Could not remove subscriber" }, { status: 500 });
  }
}
