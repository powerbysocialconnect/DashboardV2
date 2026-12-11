import { NextRequest } from "next/server";
import { handleAdminStorePlanPut } from "@/lib/billing/adminStorePlan";

/**
 * PUT /api/admin/stores/[id]/plan
 * Update the billing plan for a store.
 * Admins only.
 */
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleAdminStorePlanPut(request, params.id);
}
