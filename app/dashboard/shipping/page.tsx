"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Truck } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import type { Store } from "@/types/database";
import { ProfilesList } from "@/components/dashboard/shipping/ProfilesList";
import { ProfileZones } from "@/components/dashboard/shipping/ProfileZones";
import { PickupLocations } from "@/components/dashboard/shipping/PickupLocations";
import { ParcelPresets } from "@/components/dashboard/shipping/ParcelPresets";
import { ShippingTestQuote } from "@/components/dashboard/shipping/ShippingTestQuote";
import { createDefaultShipping, loadShippingAdmin, type ShippingAdminData } from "@/components/dashboard/shipping/shippingData";

export default function ShippingPage() {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [data, setData] = useState<ShippingAdminData | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [settingUp, setSettingUp] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const reload = useCallback(
    async (storeId: string) => {
      try {
        const next = await loadShippingAdmin(supabase, storeId);
        setData(next);
        setSelectedId((cur) => (next.profiles.some((p) => p.id === cur) ? cur : next.profiles.find((p) => p.is_default)?.id ?? next.profiles[0]?.id ?? ""));
      } catch {
        toast.error("Could not load your shipping settings");
      }
    },
    [supabase]
  );

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }
      const { data: stores } = await supabase
        .from("stores")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1);
      if (!stores || stores.length === 0) {
        router.push("/login");
        return;
      }
      const current = stores[0] as Store;
      setStore(current);
      await reload(current.id);
      setLoading(false);
    }
    init();
  }, [supabase, router, reload]);

  const setUp = async () => {
    if (!store) return;
    setSettingUp(true);
    try {
      await createDefaultShipping(supabase, store.id);
      toast.success("Shipping is set up. Edit the rate to match your prices.");
      await reload(store.id);
    } catch {
      toast.error("Could not set up shipping");
    } finally {
      setSettingUp(false);
    }
  };

  if (loading || !store || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const currency = store.currency || "GBP";
  const refresh = () => reload(store.id);
  const selected = data.profiles.find((p) => p.id === selectedId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Shipping</h1>
        <p className="text-sm text-muted-foreground">Choose where you deliver and what shoppers pay.</p>
      </div>

      {data.profiles.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <Truck className="h-10 w-10 text-muted-foreground" />
            <div>
              <p className="font-medium">You have not set up shipping yet</p>
              <p className="mx-auto max-w-md text-sm text-muted-foreground">
                We will create a default profile with a United Kingdom zone and a free Standard rate, which you can then edit.
              </p>
            </div>
            <Button className="min-h-11" onClick={setUp} disabled={settingUp}>
              {settingUp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Set up shipping
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <ProfilesList
            supabase={supabase}
            storeId={store.id}
            profiles={data.profiles}
            counts={data.productCounts}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChanged={refresh}
          />
          {selected && <ProfileZones supabase={supabase} profile={selected} pickups={data.pickups} currency={currency} onChanged={refresh} />}
          <PickupLocations supabase={supabase} storeId={store.id} pickups={data.pickups} onChanged={refresh} />
          <ParcelPresets supabase={supabase} storeId={store.id} parcels={data.parcels} onChanged={refresh} />
          <ShippingTestQuote supabase={supabase} storeId={store.id} profiles={data.profiles} currency={currency} />
        </>
      )}
    </div>
  );
}
