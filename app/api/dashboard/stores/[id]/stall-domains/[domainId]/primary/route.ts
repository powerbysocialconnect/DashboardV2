import { NextRequest, NextResponse } from "next/server";
import { setPrimaryDomain } from "@/lib/domains/service";
import { domainFail, openDomainStall, ownedDomainId } from "@/lib/stalls/domainRoute";

export async function POST(_req: NextRequest, props: { params: Promise<{ id: string; domainId: string }> }) {
  try {
    const { id, domainId } = await props.params;
    const opened = await openDomainStall(id, { requireAllowed: true });
    if ("error" in opened) return opened.error;
    if (!(await ownedDomainId(opened.access.admin, opened.store.id, domainId)))
      return NextResponse.json({ error: "Domain not found." }, { status: 404 });
    const domain = await setPrimaryDomain(domainId, opened.access.user.id);
    return NextResponse.json({ domain });
  } catch (err) {
    return domainFail(err);
  }
}
