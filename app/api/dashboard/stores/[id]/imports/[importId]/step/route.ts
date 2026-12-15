import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { runStoreImportStep } from "@/lib/imports/importRunner";
import type { ImportDuplicateMode } from "@/lib/imports/types";

export const maxDuration = 60;

/**
 * POST /api/dashboard/stores/[id]/imports/[importId]/step
 * Client-driven resumable chunk runner (up to 10 products + images per call).
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string; importId: string }> }
) {
  const { id: storeId, importId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Import", detail: "Ran an import step" });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = (await request.json().catch(() => ({}))) as {
      duplicateMode?: ImportDuplicateMode;
      publishImmediately?: boolean;
      maxItemsToImport?: number | null;
    };

    const res = await runStoreImportStep(access.admin, {
      storeId,
      importId,
      isAdmin: access.isAdmin,
      duplicateMode:
        body.duplicateMode === "update" || body.duplicateMode === "skip"
          ? body.duplicateMode
          : undefined,
      publishImmediately:
        typeof body.publishImmediately === "boolean" ? body.publishImmediately : undefined,
      maxItemsToImport:
        typeof body.maxItemsToImport === "number" ? body.maxItemsToImport : undefined,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    if (res.done && access.store.subdomain) {
      revalidatePath(`/store/${access.store.subdomain}`, "layout");
    }

    return access.logSaved(NextResponse.json(res));
  } catch (err: unknown) {
    console.error("[dashboard/imports/step POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Import step failed" },
      { status: 500 }
    );
  }
}
