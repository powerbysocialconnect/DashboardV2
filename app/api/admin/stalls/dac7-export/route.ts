import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { dac7SellerClassification, sellerKindLabel } from "@/lib/stalls/sellerKind";

const DAC7_SALES_THRESHOLD = 30;
const DAC7_EUR_THRESHOLD = 2000;
const PAGE_SIZE = 1000;

const CURRENCY_TO_EUR: Record<string, number> = {
  EUR: 1,
  GBP: 1.18,
  USD: 0.92,
};

const EUR_RATE_SOURCE = "ECB reference rate (static 2026-12: EUR=1.00, GBP=1.18, USD=0.92)";

function getEurRate(currency: string): number {
  return CURRENCY_TO_EUR[currency.toUpperCase()] ?? 1;
}

function toEurApprox(amount: number, currency: string): number {
  return Math.round(amount * getEurRate(currency) * 100) / 100;
}

function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * GET /api/admin/stalls/dac7-export?year=2026&format=csv|json
 * Yearly DAC7 / UK DPR export for stall sellers with 30+ completed sales or €2,000+ gross consideration
 * (item subtotal + postage, excluding Buyer Protection), aggregated per currency with full paging.
 * A seller who upgraded to a store stays in with the stall orders taken before the upgrade; their
 * store orders are left out, like every other store's.
 */
export async function GET(request: NextRequest) {
  try {
    await requireAdminUser();
    const admin = createAdminClient();

    const yearParam = Number(request.nextUrl.searchParams.get("year"));
    const currentYear = new Date().getUTCFullYear();
    const year =
      Number.isInteger(yearParam) && yearParam >= 2024 && yearParam <= currentYear + 1
        ? yearParam
        : currentYear;
    const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";

    const startIso = `${year}-01-01T00:00:00.000Z`;
    const endIso = `${year + 1}-01-01T00:00:00.000Z`;

    const { data: stalls, error: stallsErr } = await admin
      .from("stores")
      .select("id, lane, name, subdomain, owner_id, seller_type, trader_kind, business_contact")
      .or("lane.eq.stall,stall_upgrade.not.is.null");

    if (stallsErr) {
      return NextResponse.json({ error: "Could not load stalls." }, { status: 500 });
    }

    type Dac7StallRow = {
      id: string;
      lane: string | null;
      name: string | null;
      subdomain: string | null;
      owner_id: string;
      seller_type: string | null;
      trader_kind: string | null;
      business_contact: unknown;
    };
    type Dac7ProfileRow = { id: string; email: string | null; full_name: string | null };
    type Dac7OrderRow = {
      id: string;
      store_id: string;
      subtotal: number | string | null;
      shipping_cost: number | string | null;
      total: number | string | null;
      currency: string | null;
      status: string | null;
      payment_status: string | null;
      refund_status: string | null;
      cancelled_at: string | null;
      issue_seller_deduction_minor: number | null;
      is_stall_order: boolean | null;
    };

    const stallList = (stalls ?? []) as Dac7StallRow[];
    const stallIds = stallList.map((s) => s.id);
    if (stallIds.length === 0) {
      if (format === "json") return NextResponse.json({ year, rows: [] });
      return new NextResponse("store_id,stall_name,year\n", {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="stalls-dac7-dpr-${year}.csv"`,
        },
      });
    }

    const { data: profiles } = await admin
      .from("profiles")
      .select("id, email, full_name")
      .in(
        "id",
        Array.from(new Set(stallList.map((s) => s.owner_id).filter(Boolean)))
      );

    // Page through all orders in the year so Supabase's 1000-row cap never truncates counts
    const allOrders: Dac7OrderRow[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data: page, error: ordersErr } = await admin
        .from("orders")
        .select(
          "id, store_id, subtotal, shipping_cost, total, currency, status, payment_status, refund_status, cancelled_at, issue_seller_deduction_minor, is_stall_order"
        )
        .in("store_id", stallIds)
        .gte("created_at", startIso)
        .lt("created_at", endIso)
        .order("id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (ordersErr) {
        return NextResponse.json({ error: "Could not load orders for export." }, { status: 500 });
      }
      const batch = (page ?? []) as Dac7OrderRow[];
      allOrders.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }

    const upgradedIds = new Set(stallList.filter((s) => s.lane !== "stall").map((s) => s.id));

    const profileMap = new Map(((profiles ?? []) as Dac7ProfileRow[]).map((p) => [p.id, p]));

    // Aggregate per (store_id, currency) and track seller-wide totals for threshold check
    const byStoreCurrency = new Map<
      string,
      Map<string, { count: number; sellerConsideration: number }>
    >();

    for (const ord of allOrders) {
      if (ord.cancelled_at || ord.refund_status === "refunded") continue;
      if (upgradedIds.has(ord.store_id) && !ord.is_stall_order) continue;
      const status = String(ord.status ?? "").toLowerCase();
      const paid =
        ord.payment_status === "paid" ||
        ["paid", "completed", "shipped", "delivered", "fulfilled"].includes(status);
      if (!paid) continue;

      const currency = String(ord.currency || "GBP").toUpperCase();
      // Reportable consideration paid to the seller: item subtotal + postage, excluding Buyer Protection and
      // whatever part refunds took back out of their payout
      const consideration =
        (ord.subtotal != null
          ? Number(ord.subtotal) + Number(ord.shipping_cost ?? 0)
          : Number(ord.total ?? 0)) -
        Number(ord.issue_seller_deduction_minor ?? 0) / 100;

      let storeMap = byStoreCurrency.get(ord.store_id);
      if (!storeMap) {
        storeMap = new Map();
        byStoreCurrency.set(ord.store_id, storeMap);
      }
      const cur = storeMap.get(currency) ?? { count: 0, sellerConsideration: 0 };
      cur.count += 1;
      cur.sellerConsideration += consideration;
      storeMap.set(currency, cur);
    }

    const rows: Array<{
      store_id: string;
      stall_name: string;
      subdomain: string;
      seller_type: string;
      trader_kind: string;
      seller_kind_label: string;
      dac7_classification: string;
      seller_name: string;
      seller_email: string;
      country: string;
      tax_id_tin: string;
      business_reg_number: string;
      address: string;
      currency: string;
      completed_orders_count: number;
      gross_consideration: string;
      eur_rate_used: string;
      eur_rate_source: string;
      eur_equivalent_approx: string;
      qualifies_30_sales: string;
      qualifies_2000_eur: string;
      year: number;
    }> = [];

    for (const s of stallList) {
      const storeMap = byStoreCurrency.get(s.id);
      if (!storeMap || storeMap.size === 0) continue;

      let totalOrders = 0;
      let totalEur = 0;
      for (const [currency, st] of storeMap.entries()) {
        totalOrders += st.count;
        totalEur += toEurApprox(st.sellerConsideration, currency);
      }
      const qualifies30 = totalOrders >= DAC7_SALES_THRESHOLD;
      const qualifies2000 = totalEur >= DAC7_EUR_THRESHOLD;
      if (!qualifies30 && !qualifies2000) continue;

      const owner = profileMap.get(s.owner_id);
      const biz = (s.business_contact && typeof s.business_contact === "object"
        ? s.business_contact
        : {}) as Record<string, unknown>;

      for (const [currency, st] of storeMap.entries()) {
        const eurApprox = toEurApprox(st.sellerConsideration, currency);
        rows.push({
          store_id: s.id,
          stall_name: s.name ?? "",
          subdomain: s.subdomain ?? "",
          seller_type: s.seller_type ?? "private",
          trader_kind: s.trader_kind ?? "",
          seller_kind_label: sellerKindLabel(s.seller_type, s.trader_kind),
          dac7_classification: dac7SellerClassification(s.seller_type, s.trader_kind),
          seller_name: String(biz.businessName || owner?.full_name || ""),
          seller_email: String(biz.email || owner?.email || ""),
          country: String(biz.country || "GB"),
          tax_id_tin: String(biz.tin || biz.taxId || ""),
          business_reg_number: String(biz.regNumber || biz.registrationNumber || ""),
          address: String(biz.address || ""),
          currency,
          completed_orders_count: st.count,
          gross_consideration: st.sellerConsideration.toFixed(2),
          eur_rate_used: getEurRate(currency).toFixed(4),
          eur_rate_source: EUR_RATE_SOURCE,
          eur_equivalent_approx: eurApprox.toFixed(2),
          qualifies_30_sales: qualifies30 ? "yes" : "no",
          qualifies_2000_eur: qualifies2000 ? "yes" : "no",
          year,
        });
      }
    }

    if (format === "json") {
      return NextResponse.json({ year, rows });
    }

    const headers = [
      "store_id",
      "stall_name",
      "subdomain",
      "seller_type",
      "trader_kind",
      "seller_kind_label",
      "dac7_classification",
      "seller_name",
      "seller_email",
      "country",
      "tax_id_tin",
      "business_reg_number",
      "address",
      "currency",
      "completed_orders_count",
      "gross_consideration",
      "eur_rate_used",
      "eur_rate_source",
      "eur_equivalent_approx",
      "qualifies_30_sales",
      "qualifies_2000_eur",
      "year",
    ] as const;

    const lines = [
      headers.join(","),
      ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(",")),
    ];

    return new NextResponse(`${lines.join("\n")}\n`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="stalls-dac7-dpr-${year}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
