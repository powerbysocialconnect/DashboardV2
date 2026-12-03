import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { checkDomain } from "@/lib/domains/service";

export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string; domainId: string }> }
) {
  try {
    const { user } = await requireAdminUser();
    const { domainId } = await props.params;
    const domain = await checkDomain(domainId, user.id, { skipRateLimit: true });
    return NextResponse.json({ domain });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
