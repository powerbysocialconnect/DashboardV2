import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { removeDomain } from "@/lib/domains/service";

export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; domainId: string }> }
) {
  try {
    const { user } = await requireAdminUser();
    const { domainId } = await props.params;
    const result = await removeDomain(domainId, user.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
