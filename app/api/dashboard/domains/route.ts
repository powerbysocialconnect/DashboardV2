import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireMerchantStore } from "@/lib/domains/auth";
import { connectDomain, listStoreDomains } from "@/lib/domains/service";
import { createAdminClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { noteAdminEdit } from "@/lib/admin/editStoreServer";

export async function GET(request: NextRequest) {
  try {
    const storeId = request.nextUrl.searchParams.get("storeId");
    const { store } = await requireMerchantStore(storeId);
    const admin = createAdminClient();
    const [domains, entitlements] = await Promise.all([
      listStoreDomains(store.id),
      getStoreEntitlements(admin, store.id),
    ]);
    return NextResponse.json({
      domains,
      customDomainAllowed: entitlements.customDomainAllowed,
      planSlug: entitlements.planSlug,
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { user, store } = await requireMerchantStore(body?.storeId);
    const domain = typeof body?.domain === "string" ? body.domain : "";
    const domains = await connectDomain(store.id, domain, user.id, "self");
    if (store.owner_id !== user.id) {
      // requireMerchantStore only lets a non-owner through when they are an admin.
      await noteAdminEdit({
        profile: { id: user.id, is_admin: true },
        store,
        area: "Domain",
        detail: `Connected ${domain}`,
      });
    }
    return NextResponse.json({ domains }, { status: 201 });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
