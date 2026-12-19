import { NextRequest } from "next/server";
import {
  handleReviewsAddonConfirmGet,
  handleReviewsAddonDelete,
  handleReviewsAddonPost,
} from "@/lib/billing/reviewsAddon";

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  return handleReviewsAddonConfirmGet(request, id);
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  return handleReviewsAddonPost(request, id);
}

export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  return handleReviewsAddonDelete(request, id);
}
