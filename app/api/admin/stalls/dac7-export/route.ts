import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";

const DAC7_SALES_THRESHOLD = 30;
const DAC7_EUR_THRESHOLD = 2000;

const CURRENCY_TO_EUR: Record<string, number> = {
  EUR: 1,
  GBP: 1.18,
  USD: 0.92,
};

function toEurApprox(amount: number, currency: string): number {
  const rate = CURRENCY_TO_EUR[currency.toUpperCase()] ?? 1;
  return Math.round(amount * rate * 100) / 100;
}

function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * GET /api/admin/stalls/dac7-export?year=2026&format=csv|json
 * Yearly DAC7 / UK DPR export for stall sellers with 30+ sales or €2,000+ gross consideration.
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
      .select("id, name, subdomain, owner_id, seller_type, business_contact")
      .eq("lane", "stall");

    if (stallsErr) {
      return NextResponse.json({ error: "Could not load stalls." }, { status: 500 });
    }

    type Dac7StallRow = {
      id: string;
      name: string | null;
      subdomain: string | null;
      owner_id: string;
      seller_type: string | null;
      business_contact: unknown;
    };
    type Dac7ProfileRow = { id: string; email: string | null; full_name: string | null };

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

    const [{ data: orders }, { data: profiles }] = await Promise.all([
      admin
        .from("orders")
        .select("id, store_id, total, subtotal, currency, status, payment_status, refund_status, cancelled_at")
        .in("store_id", stallIds)
        .gte("created_at", startIso)
        .lt("created_at", endIso),
      admin
        .from("profiles")
        .select("id, email, full_name")
        .in(
          "id",
          Array.from(new Set(stallList.map((s) => s.owner_id).filter(Boolean)))
        ),
    ]);

    const profileMap = new Map(((profiles ?? []) as Dac7ProfileRow[]).map((p) => [p.id, p]));

    const statsByStore = new Map<
      string,
      { count: number; gross: number; currency: string }
    >();

    for (const ord of orders ?? []) {
      if (ord.cancelled_at || ord.refund_status === "refunded") continue;
      const status = String(ord.status ?? "").toLowerCase();
      const paid =
        ord.payment_status === "paid" ||
        ["paid", "completed", "shipped", "delivered", "fulfilled"].includes(status);
      if (!paid) continue;

      const cur = statsByStore.get(ord.store_id) ?? {
        count: 0,
        gross: 0,
        currency: String(ord.currency || "GBP").toUpperCase(),
      };
      cur.count += 1;
      cur.gross += Number(ord.total ?? ord.subtotal ?? 0);
      statsByStore.set(ord.store_id, cur);
    }

    const rows = stallList
      .map((s) => {
        const st = statsByStore.get(s.id) ?? { count: 0, gross: 0, currency: "GBP" };
        const eurApprox = toEurApprox(st.gross, st.currency);
        const qualifies30 = st.count >= DAC7_SALES_THRESHOLD;
        const qualifies2000 = eurApprox >= DAC7_EUR_THRESHOLD;
        if (!qualifies30 && !qualifies2000) return null;

        const owner = profileMap.get(s.owner_id);
        const biz = (s.business_contact && typeof s.business_contact === "object"
          ? s.business_contact
          : {}) as Record<string, unknown>;

        return {
          store_id: s.id,
          stall_name: s.name ?? "",
          subdomain: s.subdomain ?? "",
          seller_type: s.seller_type ?? "private",
          seller_name: String(biz.businessName || owner?.full_name || ""),
          seller_email: String(biz.email || owner?.email || ""),
          country: String(biz.country || "GB"),
          tax_id_tin: String(biz.tin || biz.taxId || ""),
          business_reg_number: String(biz.regNumber || biz.registrationNumber || ""),
          address: String(biz.address || ""),
          currency: st.currency,
          completed_orders_count: st.count,
          gross_consideration: st.gross.toFixed(2),
          eur_equivalent_approx: eurApprox.toFixed(2),
          qualifies_30_sales: qualifies30 ? "yes" : "no",
          qualifies_2000_eur: qualifies2000 ? "yes" : "no",
          year,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (format === "json") {
      return NextResponse.json({ year, rows });
    }

    const headers = [
      "store_id",
      "stall_name",
      "subdomain",
      "seller_type",
      "seller_name",
      "seller_email",
      "country",
      "tax_id_tin",
      "business_reg_number",
      "address",
      "currency",
      "completed_orders_count",
      "gross_consideration",
      "eur_equivalent_approx",
      "qualifies_30_sales",
      "qualifies_2000_eur",
      "year",
    ] as const;

    const csvLines = [
      headers.join(","),
      ...rows.map((row) => headers.map((h) => csvCell(row[h])).join(",")),
    ];

    return new NextResponse(csvLines.join("\n"), {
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
