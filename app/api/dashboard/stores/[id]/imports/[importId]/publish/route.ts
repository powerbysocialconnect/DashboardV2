import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { publishImportedProducts } from "@/lib/imports/importRunner";

/**
 * POST /api/dashboard/stores/[id]/imports/[importId]/publish
 * One-click "Show these on your store" action after import.
 */
export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string; importId: string }> }
) {
  const { id: storeId, importId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Import", detail: "Published an import" });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const res = await publishImportedProducts(access.admin, { storeId, importId });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    if (access.store.subdomain) {
      revalidatePath(`/store/${access.store.subdomain}`, "layout");
    }

    return access.logSaved(NextResponse.json(res));
  } catch (err: unknown) {
    console.error("[dashboard/imports/publish POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to show imported products" },
      { status: 500 }
    );
  }
}
