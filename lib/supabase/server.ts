import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  const host = ((await headers()).get("host") || "").split(":")[0].toLowerCase();
  const isProdDomain =
    host === "pixeocommerce.com" || host.endsWith(".pixeocommerce.com");

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(
                name,
                value,
                (isProdDomain
                  ? {
                      ...options,
                      domain: ".pixeocommerce.com",
                      path: "/",
                      sameSite: "lax",
                      secure: true,
                    }
                  : options) as any
              )
            );
          } catch {
            // Server component — cookie setting is ignored
          }
        },
      },
    }
  );
}

export function createAdminClient() {
  const { createClient } = require("@supabase/supabase-js");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
