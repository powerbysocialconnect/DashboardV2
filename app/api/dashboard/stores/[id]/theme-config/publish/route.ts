import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isStallStore } from "@/lib/stalls/plans";
import { doesSetupRequestAllowStyling, STALL_SETUP_STYLING_LOCKED_ERROR } from "@/lib/stalls/setupService";
import { publishStoreThemeDraftPayload } from "@/lib/themes/themeConfigService";

/**
 * POST /api/dashboard/stores/[id]/theme-config/publish
 * Promotes stored draft_* (or an explicitly supplied body, validated with the same rules
 * and plan checks) to the live storefront and clears draft_*.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Design", detail: "Published design changes" }, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (
      isStallStore(access.store) &&
      access.store.owner_id !== access.user.id && !access.isCoOwner &&
      !doesSetupRequestAllowStyling(access.setupRequest)
    ) {
      return NextResponse.json(
        { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
        { status: 403 }
      );
    }

    let body: Record<string, unknown> | null = null;
    try {
      const text = await request.text();
      if (text.trim()) {
        body = JSON.parse(text) as Record<string, unknown>;
      }
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const result = await publishStoreThemeDraftPayload(access.admin, {
      storeId,
      actorUserId: access.user.id,
      isAdmin: access.isAdmin,
      body: body
        ? {
            themeCode: body.themeCode,
            tokens: body.tokens as Record<string, unknown> | undefined,
            sections: body.sections as Record<string, Record<string, unknown>> | undefined,
            sectionOrder: body.sectionOrder,
            logoUrl: body.logoUrl,
          }
        : null,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.details ? { details: result.details } : {}),
          ...(result.requiresUpgrade ? { requiresUpgrade: true } : {}),
          ...(result.requiredPlan ? { requiredPlan: result.requiredPlan } : {}),
        },
        { status: result.status }
      );
    }

    return access.logSaved(
      NextResponse.json({
        success: true,
        themeCode: result.themeCode,
        sectionOrder: result.sectionOrder,
        publishedAt: result.publishedAt,
      })
    );
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/publish POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to publish theme" },
      { status: 500 }
    );
  }
}
