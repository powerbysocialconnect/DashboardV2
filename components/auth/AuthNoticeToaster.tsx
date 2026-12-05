"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { clearAuthNotice, takeAuthNotice } from "@/lib/auth-notice";

export function AuthNoticeToaster() {
  const pathname = usePathname();
  const waitingForSession = useRef(false);
  const welcomeShown = useRef(false);

  useEffect(() => {
    const consumeNotice = () => {
      const notice = takeAuthNotice();
      if (!notice) return;

      if (notice === "signed_out") {
        waitingForSession.current = false;
        welcomeShown.current = false;
        clearAuthNotice();
        toast.success("You've been signed out.", { duration: 3500 });
        return;
      }

      if (welcomeShown.current || waitingForSession.current) return;

      waitingForSession.current = true;
      const supabase = createClient();

      async function showWelcomeWhenSignedIn() {
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        if (welcomeShown.current) break;
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const fullName = user.user_metadata?.full_name;
          const firstName =
            typeof fullName === "string" ? fullName.trim().split(/\s+/)[0] : "";
          toast.success(
            firstName
              ? `Welcome back, ${firstName}`
              : `Signed in as ${user.email || "your account"}`,
            { duration: 3500 },
          );
          welcomeShown.current = true;
          waitingForSession.current = false;
          return;
        }

        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
      if (!welcomeShown.current) clearAuthNotice();
      waitingForSession.current = false;
      }

      void showWelcomeWhenSignedIn();
    };

    window.addEventListener("pxc-auth-notice", consumeNotice);
    consumeNotice();
    return () => window.removeEventListener("pxc-auth-notice", consumeNotice);
  }, [pathname]);

  return null;
}
