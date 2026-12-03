import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\r\n");
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  const exportType = request.nextUrl.searchParams.get("type");
  if (exportType !== "products" && exportType !== "orders") {
    return NextResponse.json(
      { error: "Invalid export type. Use ?type=products or ?type=orders." },
      { status: 400 }
    );
  }

  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: store, error: storeError } = await admin
    .from("stores")
    .select("id, owner_id, subdomain, currency")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  if (store.owner_id !== user.id) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const slug = (store.subdomain || store.id).replace(/[^a-z0-9-_]/gi, "-");

  if (exportType === "products") {
    const { data: products, error } = await admin
      .from("products")
      .select("id, name, description, price, stock_quantity, is_active, created_at")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const csv = toCsv(
      ["id", "name", "description", "price", "currency", "stock_quantity", "is_active", "created_at"],
      (products || []).map((p: Record<string, unknown>) => [
        p.id,
        p.name,
        p.description,
        p.price,
        store.currency || "GBP",
        p.stock_quantity,
        p.is_active,
        p.created_at,
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slug}-products.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const { data: orders, error } = await admin
    .from("orders")
    .select("id, customer_email, customer_name, total_amount, currency, status, fulfillment_status, created_at")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const csv = toCsv(
    [
      "id",
      "customer_email",
      "customer_name",
      "total_amount",
      "currency",
      "status",
      "fulfillment_status",
      "created_at",
    ],
    (orders || []).map((o: Record<string, unknown>) => [
      o.id,
      o.customer_email,
      o.customer_name,
      o.total_amount,
      o.currency || store.currency || "GBP",
      o.status,
      o.fulfillment_status,
      o.created_at,
    ])
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-orders.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
