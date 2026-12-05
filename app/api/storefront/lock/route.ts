import { NextRequest } from "next/server";
import { clearAccessCookieHeader } from "@/lib/storefront/access";
import { isSameOriginRequest } from "@/lib/storefront/unlockHandler";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const location = new URL("/", request.url).toString();
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      "Set-Cookie": clearAccessCookieHeader(),
    },
  });
}
