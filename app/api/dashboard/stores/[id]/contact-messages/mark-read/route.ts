import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkEnquiryAccess, markEnquiriesViewed } from "@/lib/dashboard/contactEnquiries";

/** POST: marks the store's unread website contact enquiries as viewed. */
export async function POST(_request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id: storeId } = await props.params;
    const access = await checkEnquiryAccess(storeId);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const updated = await markEnquiriesViewed(createAdminClient(), storeId);
    return NextResponse.json({ updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to mark enquiries read" }, { status: 500 });
  }
}
