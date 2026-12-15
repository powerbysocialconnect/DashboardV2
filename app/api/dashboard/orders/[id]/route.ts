import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";

import { ORDER_ITEM_IMAGE_SELECT } from "@/lib/commerce/orderItemImage";

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select("*, customers!customer_id(id, name, email), stores!inner(id, name, subdomain, currency, owner_id)")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const viewOnly = (order as any).stores?.owner_id !== user.id;
    if (viewOnly) {
      // Platform admins may read a client's order; changing it stays with the owner.
      const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
      if (profile?.is_admin !== true) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const [{ data: items }, { data: events }] = await Promise.all([
      admin
        .from("order_items")
        .select(ORDER_ITEM_IMAGE_SELECT)
        .eq("order_id", id),
      admin
        .from("store_events")
        .select("id, source, event_type, event_status, payload, created_at")
        .eq("order_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    return NextResponse.json({
      order,
      items: items ?? [],
      events: events ?? [],
      viewOnly,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load order";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
