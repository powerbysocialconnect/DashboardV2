import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireDomainOwnership } from "@/lib/domains/auth";
import { checkDomain, DomainServiceError } from "@/lib/domains/service";
import { createAdminClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";

export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const { user, domainRow } = await requireDomainOwnership(id);
    const entitlements = await getStoreEntitlements(createAdminClient(), domainRow.store_id);
    if (!entitlements.customDomainAllowed) {
      throw new DomainServiceError(
        "Custom domains are included from the Starter plan (GBP 10/mo) and up.",
        403,
        "PLAN_UPGRADE_REQUIRED"
      );
    }
    const domain = await checkDomain(id, user.id);
    return NextResponse.json({ domain });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
