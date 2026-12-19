import { NextResponse } from "next/server";
import { repairLaunchedSites } from "@/lib/stores/launchVision";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Verify admin status
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    
    // Using admin client to bypass RLS for updating other users' stores
    const adminClient = createAdminClient();

    const { data: profile } = await adminClient
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden: admin access required" }, { status: 403 });
    }

    // Which site goes live is decided here from the launched forms, never by the browser.
    return NextResponse.json(await repairLaunchedSites(adminClient));
  } catch (error) {
    console.error("Sync API Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
