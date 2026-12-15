import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { generateStoreConfigFromVision } from "@/lib/stores/generateStoreConfigFromVision";
import { VisionTargetError } from "@/lib/stores/visionTarget";
import { createDefaultOnboardingTasks } from "@/lib/stores/onboarding";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { visionFormId, storeId } = await request.json();

    if (!visionFormId) {
      return NextResponse.json(
        { error: "visionFormId is required" },
        { status: 400 }
      );
    }

    if (storeId != null && typeof storeId !== "string") {
      return NextResponse.json({ error: "storeId is not valid" }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const result = await generateStoreConfigFromVision(
      adminClient,
      visionFormId,
      user.id,
      storeId
    );

    await createDefaultOnboardingTasks(adminClient, result.storeId, result.assignedTo ?? user.id);

    return NextResponse.json({ storeId: result.storeId, themeConfigId: result.themeConfigId });
  } catch (error: unknown) {
    if (error instanceof VisionTargetError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
