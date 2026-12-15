import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { launchVisionForm } from "@/lib/stores/launchVision";
import { VisionTargetError } from "@/lib/stores/visionTarget";

/** Launch a vision form: its site goes live. The site is checked here, not in the page. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const admin = createAdminClient();
    const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (!profile?.is_admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const storeId = body?.storeId ?? null;
    if (storeId !== null && typeof storeId !== "string") {
      return NextResponse.json({ error: "storeId is not valid" }, { status: 400 });
    }

    return NextResponse.json(await launchVisionForm(admin, id, storeId));
  } catch (error) {
    if (error instanceof VisionTargetError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Vision form launch failed:", error);
    return NextResponse.json({ error: "The launch could not be saved. Please try again." }, { status: 500 });
  }
}
