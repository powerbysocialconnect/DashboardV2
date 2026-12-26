import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { canUseBookingsAddon } from "@/lib/bookings/addon";

/**
 * PUT { granted: boolean }: switch Bookings on for one website, for support and testing.
 * Apart from what the owner pays: this never calls Stripe, and no webhook changes it.
 */
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { data: auth } = await (await createServerSupabaseClient()).auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
  if (!profile?.is_admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const granted = (await request.json().catch(() => null))?.granted;
  if (typeof granted !== "boolean") return NextResponse.json({ error: "granted must be true or false." }, { status: 400 });

  const { data: store, error: readError } = await admin
    .from("stores")
    .select("id, lane, current_plan_name, branding, bookings_addon_admin_grant")
    .eq("id", id)
    .maybeSingle();
  if (readError) return NextResponse.json({ error: "Could not read the website." }, { status: 500 });
  if (!store) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  if (granted && !canUseBookingsAddon(store)) {
    return NextResponse.json({ error: "Bookings is only for websites, not for stores or stalls." }, { status: 400 });
  }

  if (store.bookings_addon_admin_grant !== granted) {
    const { error } = await admin.from("stores").update({ bookings_addon_admin_grant: granted }).eq("id", id);
    if (error) return NextResponse.json({ error: "Could not save this." }, { status: 500 });
    await logStoreAction(admin, {
      store_id: id,
      action: granted ? "bookings_addon_granted" : "bookings_addon_grant_removed",
      details: { granted },
      performed_by: auth.user.id,
    });
  }
  return NextResponse.json({ granted });
}
