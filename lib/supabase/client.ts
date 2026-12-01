import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const isProdDomain =
    typeof window !== "undefined" &&
    (window.location.hostname === "pixeocommerce.com" ||
      window.location.hostname.endsWith(".pixeocommerce.com"));

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    isProdDomain
      ? {
          cookieOptions: {
            domain: ".pixeocommerce.com",
            path: "/",
            sameSite: "lax",
            secure: true,
          },
        }
      : undefined
  );
}
