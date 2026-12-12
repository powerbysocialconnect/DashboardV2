"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import DashboardShell, { isSiteModeHiddenDashboardPath } from "@/components/dashboard/dashboard-shell";
import { isSitePlanName } from "@/lib/themes/siteMode";
import { SiteModeContext } from "@/components/dashboard/SiteModeContext";
import { isStarterSiteExpired } from "@/lib/stores/storeState";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StoreStatusBanner } from "@/components/dashboard/StoreStatusBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowRight, Store as StoreIcon } from "lucide-react";
import type { Store } from "@/types/database";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { getNoStoreState } from "@/lib/dashboard/no-store-state";
import { getPublicStoreUrl } from "@/lib/dashboard/storeUrl";
import { markLocalManualSignOut } from "@/lib/dev-login/clientSignOut";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  // Effective plan (admin override first); undefined until known, "" for no plan.
  const [effectivePlan, setEffectivePlan] = useState<string>();
  const [isAdmin, setIsAdmin] = useState(false);
  const [noStore, setNoStore] = useState(false);
  const [hasVisionForm, setHasVisionForm] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const isMessagesPage = pathname === "/dashboard/messages";
  const isThemeEditorPage = pathname === "/dashboard/theme/editor";
  const supabase = createClient();

  useEffect(() => {
    async function loadStore() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const [{ data: stores }, { data: profile }, { data: visionForms }] = await Promise.all([
        supabase
          .from("stores")
          .select("*")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("profiles")
          .select("is_admin")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("vision_forms")
          .select("id")
          .eq("user_id", user.id)
          .limit(1),
      ]);

      if (profile?.is_admin) {
        setIsAdmin(true);
      }

      if (!stores || stores.length === 0) {
        setHasVisionForm(Boolean(visionForms?.length));
        setNoStore(true);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/dashboard/stores/${stores[0].id}/entitlements`);
        if (res.ok) setEffectivePlan((await res.json()).planSlug);
      } catch {
        // Falls back to the store's own plan below.
      }

      setStore(stores[0] as Store);
      setLoading(false);
    }

    loadStore();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void loadStore();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [supabase, router, pathname]);

  const siteMode = isSitePlanName(effectivePlan ?? store?.current_plan_name);
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  useEffect(() => setCurrentHost(window.location.host), []);
  const storeUrl = store ? getPublicStoreUrl(store, currentHost) : undefined;
  const isHiddenSiteRoute = siteMode && isSiteModeHiddenDashboardPath(pathname);

  useEffect(() => {
    // The messages page mounts the thread itself; the layout's floating
    // widget would open a second realtime channel for the same store.
    if (isMessagesPage) setUnreadMessages(0);
  }, [isMessagesPage]);

  useEffect(() => {
    if (isHiddenSiteRoute) {
      router.replace("/dashboard");
    }
  }, [isHiddenSiteRoute, router]);

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    markLocalManualSignOut();
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAFAFA]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#141312] border-t-transparent" />
      </div>
    );
  }

  if (noStore) {
    const noStoreState = getNoStoreState(hasVisionForm);
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-6">
        <Card className="max-w-md w-full text-center shadow-lg border-[#E5E0DA]">
          <CardHeader className="space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-[#F5F3F1] flex items-center justify-center">
              <StoreIcon className="w-6 h-6 text-[#141312]" />
            </div>
            <CardTitle className="text-2xl text-[#141312]">{noStoreState.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[#6B625D]">
              {noStoreState.body}
            </p>
            <div className="flex flex-col gap-2">
              <Button asChild className="w-full bg-[#141312] hover:bg-[#332E2A]">
                <a href={noStoreState.primaryHref}>
                  {noStoreState.primaryLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button asChild variant="outline" className="w-full border-[#E5E0DA]">
                <a href="https://www.pixeocommerce.com/pricing">View Store Plans</a>
              </Button>
              <Button
                variant="ghost"
                className="w-full text-[#6B625D]"
                onClick={() => setConfirmSignOut(true)}
              >
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
        <SignOutConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          onSignOut={handleSignOut}
          onSuccess={() => router.push("/login")}
        />
      </div>
    );
  }

  return (
    <DashboardShell
      storeName={store?.name}
      isAdmin={isAdmin}
      isSiteMode={siteMode}
      unreadMessagesCount={unreadMessages}
      storeUrl={storeUrl}
      onSignOut={handleSignOut}
    >
      <StoreStatusBanner
        store={store}
        onStoreUpdated={(patch) =>
          setStore((prev) => (prev ? { ...prev, ...patch } : prev))
        }
      />
      {store && isStarterSiteExpired(store as any) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>Your trial site has ended. Choose Basic Site to put it back online.</span>
          <a
            href="/dashboard/billing"
            className="inline-flex items-center rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Choose Basic Site
          </a>
        </div>
      )}
      <SiteModeContext.Provider value={siteMode}>
        {isHiddenSiteRoute ? null : children}
      </SiteModeContext.Provider>
      {isMessagesPage || isThemeEditorPage ? null : (
        <ProjectChatWidget
          storeId={store?.id}
          onUnreadChange={setUnreadMessages}
        />
      )}
    </DashboardShell>
  );
}
