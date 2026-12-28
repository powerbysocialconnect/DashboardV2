"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useEffect, useState } from "react";
import { activeStoreFilter, getActiveStoreTarget, resetActiveStoreTarget } from "@/lib/dashboard/activeStore";
import { isStoreId } from "@/lib/admin/editStore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { isStallStore } from "@/lib/stalls/plans";
import { ThemeEditor } from "@/components/theme-editor/ThemeEditor";
import { NewsletterPlanProvider } from "@/components/theme-editor/NewsletterPlanContext";
import { isNewsletterAllowed } from "@/lib/themes/newsletterPlanLock";
import { useStallSay } from "@/components/stalls/useActiveStall";

export default function MerchantThemeEditorPage() {
  const say = useStallSay();
  const w = useSiteWords();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string>("");
  const [planName, setPlanName] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const siteParam = new URLSearchParams(window.location.search).get("site");
      if (isStoreId(siteParam)) {
        const currentTarget = await getActiveStoreTarget().catch(() => null);
        if (currentTarget?.storeId !== siteParam) {
          const res = await fetch("/api/dashboard/active-store", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ storeId: siteParam }),
          }).catch(() => null);
          if (res?.ok) {
            resetActiveStoreTarget();
            window.location.replace(window.location.pathname);
            return;
          }
        }
      }

      const { data: storeData } = await supabase
        .from("stores")
        .select("id, name, current_plan_name")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (storeData) {
        setStoreId(storeData.id);
        setStoreName(storeData.name || "");
        setPlanName(storeData.current_plan_name ?? null);
      }
      setLoading(false);
    }
    void init();
  }, [router]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!storeId) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/theme">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Theme &amp; Design
          </Link>
        </Button>
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No {w.site} found for your account yet.
          </CardContent>
        </Card>
      </div>
    );
  }

  // Locked unless the plan includes the newsletter (no add-on can be bought yet).
  const isStall = isStallStore({ current_plan_name: planName });
  const newsletterLocked = !isNewsletterAllowed({ planName, hasAddon: false });

  return (
    <NewsletterPlanProvider locked={newsletterLocked}>
      <ThemeEditor
        storeId={storeId}
        mode="merchant"
        layout="studio"
        storeName={storeName}
        configEndpoint={`/api/dashboard/stores/${storeId}/theme-config`}
        uploadEndpoint={`/api/dashboard/stores/${storeId}/theme-assets`}
        backHref={isStall ? "/dashboard/stall/theme" : "/dashboard/theme"}
        backLabel={isStall ? say("Back to your stall") : "Back to Theme & Design"}
        allowThemeSwitch={true}
      />
    </NewsletterPlanProvider>
  );
}
