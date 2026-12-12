"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { MerchantBrandingCard } from "@/components/dashboard/MerchantBrandingCard";
import { getPlan } from "@/lib/billing/plans";
import { ui } from "@/components/dashboard/dashboard-shell";

export default function BrandSettingsPage() {
  const supabase = createClient();
  const [store, setStore] = useState<{ id: string; name: string } | null>(null);
  const [planSlug, setPlanSlug] = useState("starter");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("stores")
        .select("id, name")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        setStore(data as { id: string; name: string });
        const res = await fetch(`/api/dashboard/stores/${data.id}/entitlements`).catch(() => null);
        if (res?.ok) {
          const ent = await res.json();
          setPlanSlug(ent.planSlug || "starter");
        }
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
          Your store name, logo, small browser icon and brand colours. These show on every page of your store.
        </p>
      </header>
      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : store ? (
        <MerchantBrandingCard
          storeId={store.id}
          storeName={store.name}
          allowCustomColors={getPlan(planSlug).features.themeCustomization}
        />
      ) : (
        <p className={ui.muted}>We could not find your store.</p>
      )}
    </div>
  );
}
