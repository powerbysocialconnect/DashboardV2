import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireDomainOwnership } from "@/lib/domains/auth";
import { checkDomain } from "@/lib/domains/service";

export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const { user } = await requireDomainOwnership(id);
    const domain = await checkDomain(id, user.id);
    return NextResponse.json({ domain });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
