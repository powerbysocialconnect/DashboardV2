import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isStallStore } from "@/lib/stalls/plans";
import { doesSetupRequestAllowStyling, STALL_SETUP_STYLING_LOCKED_ERROR } from "@/lib/stalls/setupService";
import {
  loadStoreThemeEditorPayload,
  saveStoreThemeEditorPayload,
} from "@/lib/themes/themeConfigService";

/**
 * GET /api/dashboard/stores/[id]/theme-config
 * Owner (or admin) reads the store's theme config, resolved defaults, section order, logo, categories, and products.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const payload = await loadStoreThemeEditorPayload(access.admin, storeId);
    if (!payload) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error("[dashboard/theme-config GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/dashboard/stores/[id]/theme-config
 * Owner (or admin) saves updated theme config (tokens, sections, sectionOrder, logoUrl).
 * Enforces store ownership, plan theme entitlement, and schema validation server-side.
 */
export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Design", detail: "Saved design changes" }, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (
      isStallStore(access.store) &&
      access.memberRole === "admin" &&
      !doesSetupRequestAllowStyling(access.setupRequest)
    ) {
      return NextResponse.json(
        { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const result = await saveStoreThemeEditorPayload(access.admin, {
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
        themeCode: result.themeCode,
        sectionOrder: result.sectionOrder,
      })
    );
  } catch (err: unknown) {
    console.error("[dashboard/theme-config PUT]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
