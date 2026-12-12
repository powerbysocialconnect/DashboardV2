import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { isDevLoginEnabled } from "@/lib/dev-login/locks";
import { DEV_SIGNED_OUT_COOKIE } from "@/lib/dev-login/constants";

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();

  // Check if we have a session
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) {
    await supabase.auth.signOut();
  }

  const url = new URL(request.url);
  const response = NextResponse.redirect(new URL("/", url.origin), {
    status: 303,
  });

  // Local dev only: remember the manual sign-out so /login does not sign straight back in.
  if (isDevLoginEnabled(request.headers)) {
    response.cookies.set(DEV_SIGNED_OUT_COOKIE, "1", { path: "/", sameSite: "lax" });
  }

  return response;
}
