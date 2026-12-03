import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { setPrimaryDomain } from "@/lib/domains/service";

export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string; domainId: string }> }
) {
  try {
    const { user } = await requireAdminUser();
    const { domainId } = await props.params;
    const domain = await setPrimaryDomain(domainId, user.id);
    return NextResponse.json({ domain });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
