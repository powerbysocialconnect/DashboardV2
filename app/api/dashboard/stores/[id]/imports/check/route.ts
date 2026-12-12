import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { parseStoreImportCsv } from "@/lib/imports/parsers";
import { fetchShopifyStoreByLink, fetchWooStoreByLink } from "@/lib/imports/linkFetcher";
import { stageStoreImportCheck } from "@/lib/imports/importRunner";
import type { GenericCsvColumnMapping, ImportSource } from "@/lib/imports/types";

/**
 * POST /api/dashboard/stores/[id]/imports/check
 * Validates ownership permission, parses CSV or fetches public store link,
 * checks the store plan's product cap upfront, stages items, and returns the Check summary.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = (await request.json().catch(() => null)) as {
      method?: "csv" | "link";
      source?: ImportSource;
      hasPermission?: boolean;
      csvText?: string;
      fileName?: string;
      storeUrl?: string;
      columnMapping?: GenericCsvColumnMapping;
    } | null;

    if (!body || body.hasPermission !== true) {
      return NextResponse.json(
        { error: "Please confirm you own this store or have permission to copy it." },
        { status: 400 }
      );
    }

    const method = body.method === "link" ? "link" : "csv";

    if (method === "link") {
      const storeUrl = (body.storeUrl || "").trim();
      if (!storeUrl) {
        return NextResponse.json({ error: "Enter your store's web address." }, { status: 400 });
      }
      if (body.source === "wix") {
        return NextResponse.json(
          {
            error:
              "Wix stores don't share a public product list. Export your products from Wix as a .csv file and upload it here.",
          },
          { status: 400 }
        );
      }

      const bundle =
        body.source === "woocommerce"
          ? await fetchWooStoreByLink(storeUrl)
          : await fetchShopifyStoreByLink(storeUrl);

      const summary = await stageStoreImportCheck(access.admin, {
        storeId,
        actorUserId: access.user.id,
        method: "link",
        bundle,
        sourceUrl: storeUrl,
      });

      return NextResponse.json(summary);
    }

    // CSV upload
    const csvText = typeof body.csvText === "string" ? body.csvText : "";
    if (!csvText.trim()) {
      return NextResponse.json({ error: "Upload an export file (.csv) first." }, { status: 400 });
    }

    const bundle = parseStoreImportCsv(csvText, {
      forceSource: body.source,
      columnMapping: body.columnMapping,
    });

    if (bundle.products.length === 0) {
      return NextResponse.json(
        { error: "We couldn't find any products in that file. Check the file and try again." },
        { status: 400 }
      );
    }

    const summary = await stageStoreImportCheck(access.admin, {
      storeId,
      actorUserId: access.user.id,
      method: "csv",
      bundle,
      fileName: typeof body.fileName === "string" ? body.fileName.slice(0, 180) : null,
    });

    return NextResponse.json(summary);
  } catch (err: unknown) {
    console.error("[dashboard/imports/check POST]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not check this export." },
      { status: 400 }
    );
  }
}
