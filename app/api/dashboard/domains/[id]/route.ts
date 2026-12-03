import { NextRequest, NextResponse } from "next/server";
import { domainErrorResponse, requireDomainOwnership } from "@/lib/domains/auth";
import { removeDomain } from "@/lib/domains/service";

export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const { user } = await requireDomainOwnership(id);
    const result = await removeDomain(id, user.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
