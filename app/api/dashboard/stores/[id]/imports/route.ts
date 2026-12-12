import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";

/**
 * GET /api/dashboard/stores/[id]/imports
 * Lists recent and paused/in-progress imports for the store (used by Home "Continue your import" banner).
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data, error } = await access.admin
      .from("store_imports")
      .select(
        "id, source, method, status, source_url, file_name, publish_immediately, total_items, processed_items, created_count, updated_count, skipped_count, failed_count, images_uploaded, redirects_created, warnings, summary, created_at, finished_at, undone_at"
      )
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(15);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rawImports = data ?? [];
    const completedIds = rawImports
      .filter((i: { status: string; created_count: number }) => i.status === "completed" && i.created_count > 0)
      .map((i: { id: string }) => i.id);

    const draftCountByImport = new Map<string, number>();
    if (completedIds.length > 0) {
      const { data: draftRows } = await access.admin
        .from("products")
        .select("import_id")
        .eq("store_id", storeId)
        .in("import_id", completedIds)
        .eq("status", "draft");
      for (const row of (draftRows ?? []) as Array<{ import_id: string | null }>) {
        if (row.import_id) {
          draftCountByImport.set(row.import_id, (draftCountByImport.get(row.import_id) ?? 0) + 1);
        }
      }
    }

    const imports = rawImports.map((i: { id: string; status: string; created_count: number }) => ({
      ...i,
      draft_count: i.status === "completed" ? (draftCountByImport.get(i.id) ?? 0) : 0,
    }));
    const resumable =
      imports.find((i: { status: string }) => i.status === "paused" || i.status === "running") ??
      null;

    return NextResponse.json({ imports, resumable });
  } catch (err: unknown) {
    console.error("[dashboard/imports GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load imports" },
      { status: 500 }
    );
  }
}
