import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { connectDomain, listStoreDomains } from "@/lib/domains/service";

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminUser();
    const { id: storeId } = await props.params;
    const domains = await listStoreDomains(storeId);
    return NextResponse.json({ domains });
  } catch (err) {
    return domainErrorResponse(err);
  }
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAdminUser();
    const { id: storeId } = await props.params;
    const body = await request.json().catch(() => ({}));
    const domain = typeof body?.domain === "string" ? body.domain : "";
    const skipPlanCheckReason =
      typeof body?.skipPlanCheckReason === "string" && body.skipPlanCheckReason.trim()
        ? body.skipPlanCheckReason.trim()
        : undefined;

    const domains = await connectDomain(storeId, domain, user.id, "admin", {
      skipPlanCheckReason,
      skipRateLimit: true,
    });
    return NextResponse.json({ domains }, { status: 201 });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
