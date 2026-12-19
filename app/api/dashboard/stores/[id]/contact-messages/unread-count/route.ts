import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkEnquiryAccess, countUnreadEnquiries } from "@/lib/dashboard/contactEnquiries";

/** GET: how many website contact enquiries the store has not opened yet. */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id: storeId } = await props.params;
    const access = await checkEnquiryAccess(storeId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const count = await countUnreadEnquiries(createAdminClient(), storeId);
    return NextResponse.json({ count });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to count enquiries" }, { status: 500 });
  }
}
