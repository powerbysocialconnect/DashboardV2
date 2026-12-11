import { NextRequest } from "next/server";
import { handleTrafficPackPost } from "@/lib/billing/trafficPack";

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  return handleTrafficPackPost(request, storeId);
}
