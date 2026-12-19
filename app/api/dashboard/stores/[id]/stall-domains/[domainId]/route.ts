import { NextRequest, NextResponse } from "next/server";
import { removeDomain } from "@/lib/domains/service";
import { domainFail, openDomainStall, ownedDomainId } from "@/lib/stalls/domainRoute";

/** Removing is always allowed for the owner, even on Basic, so a downgraded stall can tidy up. */
export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string; domainId: string }> }) {
  try {
    const { id, domainId } = await props.params;
    const opened = await openDomainStall(id, { requireAllowed: false });
    if ("error" in opened) return opened.error;
    if (!(await ownedDomainId(opened.access.admin, opened.store.id, domainId)))
      return NextResponse.json({ error: "Domain not found." }, { status: 404 });
    const result = await removeDomain(domainId, opened.access.user.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return domainFail(err);
  }
}
