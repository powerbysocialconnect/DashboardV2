"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { takeAuthNotice } from "@/lib/auth-notice";

export function AuthNoticeToaster() {
  const pathname = usePathname();

  useEffect(() => {
    const notice = takeAuthNotice();
    if (!notice) return;

    if (notice === "signed_out") {
      toast.success("You've been signed out.", { duration: 3500 });
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(() => {
      cancelled = true;
    }, 3000);
    const supabase = createClient();

    async function showWelcomeWhenSignedIn() {
      while (!cancelled) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const fullName = user.user_metadata?.full_name;
          const firstName =
            typeof fullName === "string" ? fullName.trim().split(/\s+/)[0] : "";
          toast.success(
            firstName ? `Welcome back, ${firstName}` : `Signed in as ${user.email}`,
            { duration: 3500 },
          );
          window.clearTimeout(timeout);
          return;
        }

        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
    }

    void showWelcomeWhenSignedIn();
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [pathname]);

  return null;
}
