import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isStallStore } from "@/lib/stalls/plans";
import { doesSetupRequestAllowStyling, STALL_SETUP_STYLING_LOCKED_ERROR } from "@/lib/stalls/setupService";
import {
  discardStoreThemeDraftPayload,
  saveStoreThemeDraftPayload,
} from "@/lib/themes/themeConfigService";

/**
 * PUT /api/dashboard/stores/[id]/theme-config/draft
 * Saves edits to draft_* columns only; live storefront is untouched until publish.
 */
export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Design", detail: "Saved a design draft" }, { allowCoOwner: true });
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

    const body = await request.json();
    const result = await saveStoreThemeDraftPayload(access.admin, {
      storeId,
      actorUserId: access.user.id,
      isAdmin: access.isAdmin,
      themeCode: body?.themeCode,
      tokens: body?.tokens,
      sections: body?.sections,
      sectionOrder: body?.sectionOrder,
      logoUrl: body?.logoUrl,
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
        hasDraft: true,
        draftUpdatedAt: result.draftUpdatedAt,
        themeCode: result.themeCode,
        sectionOrder: result.sectionOrder,
      })
    );
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/draft PUT]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save draft" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/dashboard/stores/[id]/theme-config/draft
 * Discards unpublished draft changes without touching the live store.
 */
export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Design", detail: "Discarded the design draft" }, { allowCoOwner: true });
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

    await discardStoreThemeDraftPayload(access.admin, storeId);
    return access.logSaved(NextResponse.json({ success: true, hasDraft: false }));
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/draft DELETE]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to discard draft" },
      { status: 500 }
    );
  }
}
