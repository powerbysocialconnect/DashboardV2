"use client";

import { useCallback, useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useRouter } from "next/navigation";
import { AlertTriangle, Info, Loader2, Truck } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Store } from "@/types/database";
import { countryName, guessStoreCountry } from "@/lib/shipping/countries";
import { ProfilesList } from "@/components/dashboard/shipping/ProfilesList";
import { readStallUpgrade } from "@/lib/stalls/plans";
import { ProfileZones } from "@/components/dashboard/shipping/ProfileZones";
import { PickupLocations } from "@/components/dashboard/shipping/PickupLocations";
import { ParcelPresets } from "@/components/dashboard/shipping/ParcelPresets";
import { ShippingTestQuote } from "@/components/dashboard/shipping/ShippingTestQuote";
import { CountrySelect } from "@/components/dashboard/shipping/CountrySelect";
import {
  browserLocale,
  createDefaultShipping,
  loadShippingAdmin,
  type ShippingAdminData,
} from "@/components/dashboard/shipping/shippingData";

function ShipsFromDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: string;
  onClose: () => void;
  onSave: (country: string) => Promise<void>;
}) {
  const [country, setCountry] = useState(initial);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Where do you ship from?</DialogTitle>
          <DialogDescription>Used as your domestic country and as the default in shipping tools. It does not change your zones.</DialogDescription>
        </DialogHeader>
        <CountrySelect value={country} onChange={setCountry} ariaLabel="Ships from" />
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={!country || saving}
            onClick={async () => {
              setSaving(true);
              await onSave(country);
              setSaving(false);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ShippingPage() {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [data, setData] = useState<ShippingAdminData | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [settingUp, setSettingUp] = useState(false);
  const [setupCountry, setSetupCountry] = useState("");
  const [restOfWorld, setRestOfWorld] = useState(false);
  const [editShipsFrom, setEditShipsFrom] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const reload = useCallback(
    async (storeId: string) => {
      try {
        const next = await loadShippingAdmin(supabase, storeId);
        setData(next);
        setSelectedId((cur) =>
          next.profiles.some((p) => p.id === cur) ? cur : next.profiles.find((p) => p.is_default)?.id ?? next.profiles[0]?.id ?? ""
        );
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
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1);
      if (!stores || stores.length === 0) {
        router.push("/login");
        return;
      }
      const current = stores[0] as Store;
      setStore(current);
      setSetupCountry(guessStoreCountry({ country: current.country, currency: current.currency, locale: browserLocale() }) || "");
      await reload(current.id);
      setLoading(false);
    }
    init();
  }, [supabase, router, reload]);

  const setUp = async () => {
    if (!store || !setupCountry) return;
    setSettingUp(true);
    try {
      await createDefaultShipping(supabase, store.id, setupCountry, { restOfWorld, locale: browserLocale() });
      setStore({ ...store, country: setupCountry });
      toast.success("Shipping is set up. Set your prices and switch the rates on.");
      await reload(store.id);
    } catch {
      toast.error("Could not set up shipping");
    } finally {
      setSettingUp(false);
    }
  };

  const saveShipsFrom = async (country: string) => {
    if (!store) return;
    const { error } = await supabase.from("stores").update({ country }).eq("id", store.id);
    if (error) {
      toast.error("Could not save your country");
      return;
    }
    setStore({ ...store, country });
    setEditShipsFrom(false);
    toast.success("Saved");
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

  const locale = browserLocale();
  const currency = store.currency;
  const storeCountry = store.country || null;
  const refresh = () => reload(store.id);
  const selected = data.profiles.find((p) => p.id === selectedId);
  const anyActiveRate = data.profiles.some((p) => p.shipping_zones.some((z) => z.shipping_rates.some((r) => r.active)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Shipping</h1>
          <p className="text-sm text-muted-foreground">Choose where you deliver and what shoppers pay.</p>
        </div>
        {data.profiles.length > 0 && (
          <p className="flex flex-wrap items-center gap-1 text-sm">
            <span className="text-muted-foreground">Ships from:</span>
            <span className="font-medium">{storeCountry ? countryName(storeCountry, locale) : "Not set"}</span>
            <span aria-hidden="true">·</span>
            <Button variant="link" className="min-h-11 px-1" onClick={() => setEditShipsFrom(true)}>
              {storeCountry ? "Change" : "Set"}
            </Button>
          </p>
        )}
      </div>

      {data.profiles.length === 0 ? (
        <Card>
          <CardContent className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
            <Truck className="h-10 w-10 text-muted-foreground" />
            <div>
              <p className="font-medium">You have not set up shipping yet</p>
              <p className="text-sm text-muted-foreground">
                We will create a zone for your country (and the rest of the world if you like) with a rate for you to price.
              </p>
            </div>
            <div className="w-full space-y-2 text-left">
              <Label htmlFor="setup-country">Where do you ship from?</Label>
              <CountrySelect id="setup-country" value={setupCountry} onChange={setSetupCountry} />
            </div>
            <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left text-sm">
              <input type="checkbox" className="h-5 w-5" checked={restOfWorld} onChange={(e) => setRestOfWorld(e.target.checked)} />
              Also ship to the rest of the world
            </label>
            <Button className="min-h-11 w-full" onClick={setUp} disabled={settingUp || !setupCountry}>
              {settingUp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Set up shipping
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {!anyActiveRate && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>Set your prices and switch the rates on before customers can check out.</p>
            </div>
          )}
          {readStallUpgrade(store)?.stallPostage && (
            <div className="flex items-start gap-3 rounded-lg border border-[#E5E0DA] bg-white p-4 text-sm text-[#141312]" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>Postage still works as it did on your stall. Once you change anything here, these store rates are used instead.</p>
            </div>
          )}
          <ProfilesList
            supabase={supabase}
            storeId={store.id}
            profiles={data.profiles}
            counts={data.productCounts}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChanged={refresh}
          />
          {selected && (
            <ProfileZones
              supabase={supabase}
              profile={selected}
              pickups={data.pickups}
              currency={currency}
              storeCountry={storeCountry}
              onChanged={refresh}
            />
          )}
          <PickupLocations supabase={supabase} storeId={store.id} pickups={data.pickups} storeCountry={storeCountry} onChanged={refresh} />
          <ParcelPresets supabase={supabase} storeId={store.id} parcels={data.parcels} onChanged={refresh} />
          <ShippingTestQuote supabase={supabase} storeId={store.id} profiles={data.profiles} currency={currency} storeCountry={storeCountry} />
        </>
      )}

      {editShipsFrom && (
        <ShipsFromDialog
          initial={storeCountry || guessStoreCountry({ currency: store.currency, locale }) || ""}
          onClose={() => setEditShipsFrom(false)}
          onSave={saveShipsFrom}
        />
      )}
    </div>
  );
}
