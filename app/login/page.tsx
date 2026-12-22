"use client";

import { useState, useEffect } from "react";
import { devLoginErrorMessage, isLocalLoginView } from "@/lib/dev-login/routing";
import {
  describeStallSetupNext,
  resolvePostLoginPath,
  sanitizeCallbackNextPath,
} from "@/lib/auth/callbackNext";
import { signOutHere } from "@/lib/auth/signOutHere";
import { STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Tag } from "lucide-react";
import { WelcomeAuthCard } from "@/components/auth/WelcomeAuthCard";
import { Brand, Icon, ui } from "@/components/dashboard/dashboard-shell";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { announceAuthNotice } from "@/lib/auth-notice";

function PixeoLogo() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-10 w-10 flex items-center justify-center rounded-xl overflow-hidden">
        <Image
          src="/pimain2.png"
          alt="Pixeocommerce Logo"
          width={40}
          height={40}
          className="object-contain"
          priority
        />
      </div>
      <span className="text-xl font-semibold tracking-[-0.02em] text-[#141312]">
        PixeoCommerce<span className="text-[#F4B6A6]">.</span>
      </span>
    </div>
  );
}

export default function LoginPage() {
  const [showPicker, setShowPicker] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const router = useRouter();
  const supabase = createClient();
  // Local dev only: set by the middleware after a manual sign-out (see /dev-login).
  const [localMode, setLocalMode] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [nextParam, setNextParam] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const localView = isLocalLoginView(window.location.hostname, params);
    setLocalMode(localView);
    setLocalError(localView ? devLoginErrorMessage(params.get("error")) : null);
    setNextParam(sanitizeCallbackNextPath(params.get("next")));
  }, []);

  const stallNext = describeStallSetupNext(nextParam);
  const stallPlanInfo = stallNext.isStallSetup && stallNext.plan
    ? STALL_PLAN_LIMITS[stallNext.plan]
    : null;
  const stallPriceText = stallPlanInfo
    ? stallPlanInfo.priceMonthly === 0
      ? "Free"
      : `£${stallPlanInfo.priceMonthly.toFixed(2)}/mo`
    : null;

  useEffect(() => {
    async function checkSession() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setSignedInEmail(user.email || null);
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_admin")
          .eq("id", user.id)
          .single();

        const rawNext =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("next")
            : null;
        const destination = resolvePostLoginPath(rawNext, {
          isAdmin: Boolean(profile?.is_admin),
        });
        if (destination) {
          router.push(destination);
        } else {
          setShowPicker(true);
        }
      }
    }
    checkSession();
  }, [supabase, router]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOutHere(supabase);
    } catch (error) {
      setSigningOut(false);
      throw error;
    }
    setShowPicker(false);
    setSignedInEmail(null);
    setSigningOut(false);
  }

  function chooseDashboard(path: "/dashboard" | "/admin") {
    announceAuthNotice("welcome");
    router.push(path);
  }

  return (
    <main
      className={`${ui.root} flex min-h-screen flex-col items-center justify-center px-4 py-12`}
    >
      <div className="mb-8">
        <Brand logo={<PixeoLogo />} />
      </div>

      <section
        aria-labelledby="login-title"
        className={`${ui.panel} w-full max-w-[440px] p-6 sm:p-8`}
      >
        {!showPicker ? (
          <>
            <div className="mb-8">
              {stallPlanInfo && stallPriceText && (
                <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-[#E5E0DA] bg-[#FAFAFA] px-3 py-1.5 text-xs font-medium text-[#141312]">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-[#B4553F]" aria-hidden="true" />
                  <span>
                    Opening a stall &middot; {stallPlanInfo.displayName} ({stallPriceText})
                  </span>
                </div>
              )}
              <h1 id="login-title" className={ui.heading}>
                {stallPlanInfo ? "Sign in to open your stall" : "Sign in to your account"}
              </h1>
              <p className={`mt-3 ${ui.muted}`}>
                {stallPlanInfo
                  ? stallPlanInfo.tier === "basic"
                    ? `Sign in to set up your ${stallPlanInfo.displayName} (Free, 0% seller fee).`
                    : `Sign in to set up your ${stallPlanInfo.displayName} (${stallPriceText}).`
                  : "Everything you need to manage your business."}
              </p>
            </div>

            {localMode ? (
              <div className="space-y-4">
                {localError && (
                  <p role="alert" className={`text-sm ${ui.muted}`}>
                    {localError}
                  </p>
                )}
                <a
                  href="/dev-login?manual=1"
                  className={`${ui.primary} flex w-full`}
                >
                  Open local dashboard
                  <Icon name="arrow" />
                </a>
                <p className={`text-center text-sm ${ui.muted}`}>
                  <a
                    href={nextParam ? `/login?form=1&next=${encodeURIComponent(nextParam)}` : "/login?form=1"}
                    className={`font-medium text-[#141312] underline decoration-[#B8AEA7] underline-offset-4 hover:decoration-[#141312] ${ui.focus}`}
                  >
                    Use the normal sign-in form
                  </a>
                </p>
              </div>
            ) : (
              <WelcomeAuthCard nextPath={nextParam} />
            )}

            <div className="mt-6 border-t border-[#E5E0DA] pt-6 text-center">
              <p className={`text-sm ${ui.muted}`}>
                {stallPlanInfo ? (
                  <>
                    Need an account?{" "}
                    <Link
                      href={`https://www.pixeocommerce.com/register?stall=${stallPlanInfo.tier}`}
                      className={`font-medium text-[#141312] underline decoration-[#B8AEA7] underline-offset-4 hover:decoration-[#141312] ${ui.focus}`}
                    >
                      Create one to open your stall
                    </Link>
                  </>
                ) : (
                  <>
                    New to Pixeocommerce?{" "}
                    <Link
                      href="https://www.pixeocommerce.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`font-medium text-[#141312] underline decoration-[#B8AEA7] underline-offset-4 hover:decoration-[#141312] ${ui.focus}`}
                    >
                      Get started →
                    </Link>
                  </>
                )}
              </p>
            </div>
          </>
        ) : (
          <div>
            <div className="mb-8">
              <h1 id="login-title" className={ui.heading}>
                Welcome back
              </h1>
              <p className={`mt-3 ${ui.muted}`}>
                Your account is ready when you are.
              </p>
            </div>

            {signedInEmail && (
              <div className="mb-6 rounded-lg border border-[#E5E0DA] bg-[#FAFAFA] p-4">
                <span className={`block text-sm ${ui.muted}`}>Signed in as</span>
                <span className="mt-1 block break-words font-medium">
                  {signedInEmail}
                </span>
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => chooseDashboard("/dashboard")}
                className={`${ui.primary} w-full`}
              >
                Merchant Dashboard
                <Icon name="arrow" />
              </button>
              <button
                type="button"
                onClick={() => chooseDashboard("/admin")}
                className={`${ui.button} w-full`}
              >
                Admin Dashboard
                <Icon name="arrow" />
              </button>
            </div>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                disabled={signingOut}
                className={`min-h-11 rounded px-2 text-sm underline decoration-[#B8AEA7] underline-offset-4 hover:decoration-[#141312] ${ui.focus}`}
              >
                {signingOut ? "Signing out…" : "Not you? Sign out"}
              </button>
            </div>
          </div>
        )}
      </section>

      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onSignOut={handleSignOut}
        onSuccess={() => router.push("/login")}
        message="You'll need to sign in again to access your account."
      />

      <footer className={`mt-8 text-center text-sm ${ui.muted}`}>
        © 2026 Pixeocommerce. Built for scale.
      </footer>
    </main>
  );
}
