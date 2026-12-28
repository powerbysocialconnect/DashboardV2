"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { SubscribersManager } from "@/components/dashboard/SubscribersManager";
import { Skeleton } from "@/components/ui/skeleton";

export default function SubscribersPage() {
  const w = useSiteWords();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("stores")
        .select("id")
        .eq(...(await activeStoreFilter(user.id)))
        .limit(1)
        .maybeSingle();
      if (!cancelled) {
        setStoreId(data?.id ?? null);
        setLoading(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!storeId) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-[#E5E0DA] bg-white p-8 text-center text-sm text-[#6B625D]">
        No {w.site} found for your account yet.
      </div>
    );
  }

  return (
    <SubscribersManager
      storeId={storeId}
      kind={w.site === "website" ? "website" : "store"}
      billingHref="/dashboard/billing"
    />
  );
}
