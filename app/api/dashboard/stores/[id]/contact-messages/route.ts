import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const [{ data: store }, { data: profile }] = await Promise.all([
      admin.from("stores").select("id, owner_id").eq("id", storeId).maybeSingle(),
      admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    ]);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    if (store.owner_id !== user.id && !profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const columns = "id, first_name, last_name, email, subject, message, created_at, viewed";
    const load = (select: string) =>
      admin
        .from("contact_messages")
        .select(select)
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .limit(50);

    let { data, error } = await load(`${columns}, need_option`);
    // Keep messages readable before the need_option column exists.
    if (error?.message?.includes("need_option")) ({ data, error } = await load(columns));

    if (error) {
      if (error.message?.includes("store_id")) {
        return NextResponse.json({ messages: [] });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ messages: data || [] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load contact messages" },
      { status: 500 }
    );
  }
}
