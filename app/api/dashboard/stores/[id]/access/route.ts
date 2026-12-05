import { NextRequest, NextResponse } from "next/server";

export async function PATCH(
  _request: NextRequest,
  _props: { params: Promise<{ id: string }> }
) {
  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
