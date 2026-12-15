"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { BrandSettingsCard } from "@/components/dashboard/BrandSettingsCard";
import { ui } from "@/components/dashboard/dashboard-shell";

export default function BrandSettingsPage() {
  const w = useSiteWords();
  const supabase = createClient();
  const [store, setStore] = useState<{ id: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("stores")
        .select("id")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        setStore(data as { id: string });
      }
      setLoading(false);
    }
    init();
  }, [supabase]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className={ui.heading}>Brand and logo</h1>
        <p className={`mt-2 max-w-[65ch] ${ui.muted}`}>
          Your {w.site} name, logo, small browser icon and social links. These show on every page of your {w.site}, and changes show on your {w.site} right away.
        </p>
      </header>
      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : store ? (
        <BrandSettingsCard storeId={store.id} />
      ) : (
        <p className={ui.muted}>We could not find your {w.site}.</p>
      )}
    </div>
  );
}
