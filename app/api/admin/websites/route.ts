import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import {
  bringHostedWebsiteOnline,
  listTeamWebsites,
  takeHostedWebsiteOffline,
} from "@/lib/vercel/hostedWebsites";

export async function GET() {
  try {
    await requireAdminUser();
    const adminClient = createAdminClient();
    const websites = await listTeamWebsites(adminClient);
    return NextResponse.json({ websites });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminUser();
    const { action, projectId, storeId, reason } = await request.json();

    if (!projectId || (action !== "take_offline" && action !== "bring_online")) {
      return NextResponse.json(
        { error: "projectId and valid action (take_offline | bring_online) are required" },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    let resolvedStoreId: string | null = storeId ?? null;
    if (!resolvedStoreId) {
      const { data: linked } = await adminClient
        .from("stores")
        .select("id")
        .eq("hosted_vercel_project_id", projectId)
        .maybeSingle();
      resolvedStoreId = linked?.id ?? null;
    }

    if (action === "take_offline") {
      const result = await takeHostedWebsiteOffline({
        adminClient,
        projectId,
        actorId: user.id,
        storeId: resolvedStoreId,
        reason,
      });
      return NextResponse.json({ success: true, ...result });
    }

    const result = await bringHostedWebsiteOnline({
      adminClient,
      projectId,
      actorId: user.id,
      storeId: resolvedStoreId,
      reason,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
