"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { AlertTriangle, ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ZoneEditor } from "./ZoneEditor";
import { RateEditor } from "./RateEditor";
import { REST_OF_WORLD, countryName } from "@/lib/shipping/countries";
import {
  browserLocale,
  formatMoney,
  nextPosition,
  RATE_KIND_LABELS,
  type PickupRow,
  type ProfileRow,
  type RateRow,
  type ZoneRow,
} from "./shippingData";

function zoneCountriesLabel(z: ZoneRow, locale: string): string {
  if (z.countries.includes(REST_OF_WORLD)) return "All other countries";
  const names = z.countries.slice(0, 6).map((c) => countryName(c, locale)).join(", ");
  return z.countries.length > 6 ? `${names} and ${z.countries.length - 6} more` : names;
}

/**
 * A postcode zone wins over a country-wide zone for the same country, so shoppers in those
 * postcodes only see its rates. If a pickup rate lives in an overlapping zone but not here, they lose it.
 */
function missesPickup(z: ZoneRow, zones: ZoneRow[]): boolean {
  if (z.postcode_patterns.length === 0) return false;
  if (z.shipping_rates.some((r) => r.kind === "pickup" && r.active)) return false;
  return zones.some(
    (o) =>
      o.id !== z.id &&
      o.shipping_rates.some((r) => r.kind === "pickup" && r.active) &&
      (o.countries.includes(REST_OF_WORLD) || o.countries.some((c) => z.countries.includes(c)))
  );
}

function rateSummary(r: RateRow, currency: string): string {
  switch (r.kind) {
    case "free_over":
      return `Free when the order is over ${formatMoney(currency, r.free_over_amount ?? 0)}`;
    case "pickup":
      return "Free pickup";
    case "weight": {
      const range = `${r.min_value ?? 0}${r.max_value !== null ? `–${r.max_value}` : "+"} kg`;
      return `${range} · ${formatMoney(currency, r.amount)}`;
    }
    case "price": {
      const range = `${formatMoney(currency, r.min_value ?? 0)}${r.max_value !== null ? `–${formatMoney(currency, r.max_value)}` : "+"}`;
      return `Order ${range} · ${formatMoney(currency, r.amount)}`;
    }
    default:
      return formatMoney(currency, r.amount);
  }
}

export function ProfileZones({
  supabase,
  profile,
  pickups,
  currency,
  storeCountry,
  onChanged,
}: {
  supabase: SupabaseClient;
  profile: ProfileRow;
  pickups: PickupRow[];
  currency: string;
  storeCountry: string | null;
  onChanged: () => void;
}) {
  const locale = browserLocale();
  const [rateToDelete, setRateToDelete] = useState<RateRow | null>(null);
  const [zoneEdit, setZoneEdit] = useState<{ zone: ZoneRow | null } | null>(null);
  const [rateEdit, setRateEdit] = useState<{ zone: ZoneRow; rate: RateRow | null } | null>(null);
  const zones = profile.shipping_zones;

  const swap = async (table: "shipping_zones" | "shipping_rates", a: { id: string; position: number }, b: { id: string; position: number }) => {
    // Re-number by array index so equal positions cannot get stuck.
    const [r1, r2] = await Promise.all([
      supabase.from(table).update({ position: b.position }).eq("id", a.id),
      supabase.from(table).update({ position: a.position }).eq("id", b.id),
    ]);
    if (r1.error || r2.error) toast.error("Could not change the order");
    onChanged();
  };

  const move = async (table: "shipping_zones" | "shipping_rates", list: { id: string; position: number }[], index: number, dir: -1 | 1) => {
    const other = list[index + dir];
    if (!other) return;
    const normalised = list.map((x, i) => ({ id: x.id, position: i }));
    await swap(table, normalised[index], normalised[index + dir]);
  };

  const deleteZone = async (z: ZoneRow) => {
    const { error } = await supabase.from("shipping_zones").delete().eq("id", z.id);
    if (error) return void toast.error("Could not delete the zone");
    toast.success("Zone deleted");
    onChanged();
  };
  const deleteRate = async (r: RateRow) => {
    const { error } = await supabase.from("shipping_rates").delete().eq("id", r.id);
    if (error) return void toast.error("Could not delete the rate");
    toast.success("Rate deleted");
    onChanged();
  };
  const toggleRate = async (r: RateRow) => {
    const { error } = await supabase.from("shipping_rates").update({ active: !r.active }).eq("id", r.id);
    if (error) toast.error("Could not update the rate");
    onChanged();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="text-lg">Zones and rates · {profile.name}</CardTitle>
          <CardDescription>
            When zones overlap, a postcode match wins, then a zone that lists the country, then Rest of world. Ties go to the zone higher in the list.
          </CardDescription>
        </div>
        <Button className="min-h-11" onClick={() => setZoneEdit({ zone: null })}>
          <Plus className="mr-2 h-4 w-4" />
          Add zone
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {zones.length === 0 && <p className="text-sm text-muted-foreground">No zones yet. Add one to start selling to those countries.</p>}
        {zones.map((z, zi) => (
          <div key={z.id} className="rounded-lg border">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b p-3">
              <div className="min-w-0">
                <p className="break-words font-medium">{z.name}</p>
                <p className="break-words text-sm text-muted-foreground">{zoneCountriesLabel(z, locale)}</p>
                {z.postcode_patterns.length > 0 && (
                  <p className="break-words text-sm text-muted-foreground">Postcodes: {z.postcode_patterns.join(", ")}</p>
                )}
              </div>
              <div className="flex items-center">
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${z.name} up`} disabled={zi === 0} onClick={() => move("shipping_zones", zones, zi, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${z.name} down`} disabled={zi === zones.length - 1} onClick={() => move("shipping_zones", zones, zi, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Edit ${z.name}`} onClick={() => setZoneEdit({ zone: z })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive hover:text-destructive" aria-label={`Delete ${z.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="w-[calc(100%-2rem)]">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete {z.name}?</AlertDialogTitle>
                      <AlertDialogDescription>Its rates are deleted too. Shoppers in these countries will not be able to check out.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                      <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => deleteZone(z)}>
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
            <div className="space-y-2 p-3">
              {!z.shipping_rates.some((r) => r.active) && (
                <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {z.shipping_rates.length === 0 ? "No rates yet." : "No rate is switched on."} Shoppers in this zone can&apos;t check out.
                  </span>
                </p>
              )}
              {missesPickup(z, zones) && (
                <p className="rounded-md border p-2 text-sm text-muted-foreground">
                  Shoppers in these postcodes only see this zone&apos;s rates, so they won&apos;t be offered pickup. Add a pickup rate here too if
                  they can collect.
                </p>
              )}
              {z.shipping_rates.map((r, ri) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 p-2 pl-3">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-medium">
                      {r.name} <Badge variant="outline" className="ml-1">{RATE_KIND_LABELS[r.kind]}</Badge>
                      {!r.active && (
                        <Badge variant="secondary" className="ml-1">
                          Off
                        </Badge>
                      )}
                    </div>
                    <p className="break-words text-sm text-muted-foreground">
                      {rateSummary(r, currency)}
                      {r.estimated_days ? ` · ${r.estimated_days}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center">
                    <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${r.name} up`} disabled={ri === 0} onClick={() => move("shipping_rates", z.shipping_rates, ri, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Move ${r.name} down`} disabled={ri === z.shipping_rates.length - 1} onClick={() => move("shipping_rates", z.shipping_rates, ri, 1)}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" className="min-h-11" onClick={() => toggleRate(r)}>
                      {r.active ? "Turn off" : "Turn on"}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Edit ${r.name}`} onClick={() => setRateEdit({ zone: z, rate: r })}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive hover:text-destructive" aria-label={`Delete ${r.name}`} onClick={() => setRateToDelete(r)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
              <Button variant="outline" className="min-h-11" onClick={() => setRateEdit({ zone: z, rate: null })}>
                <Plus className="mr-2 h-4 w-4" />
                Add rate
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
      <AlertDialog open={Boolean(rateToDelete)} onOpenChange={(o) => !o && setRateToDelete(null)}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {rateToDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Shoppers will no longer be offered this rate. You can switch a rate off instead to keep it.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (rateToDelete) deleteRate(rateToDelete);
                setRateToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {zoneEdit && (
        <ZoneEditor
          key={zoneEdit.zone?.id ?? "new"}
          open
          onOpenChange={(o) => !o && setZoneEdit(null)}
          supabase={supabase}
          profileId={profile.id}
          zone={zoneEdit.zone}
          nextPosition={nextPosition(zones)}
          storeCountry={storeCountry}
          onSaved={onChanged}
        />
      )}
      {rateEdit && (
        <RateEditor
          key={rateEdit.rate?.id ?? `new-${rateEdit.zone.id}`}
          open
          onOpenChange={(o) => !o && setRateEdit(null)}
          supabase={supabase}
          zoneId={rateEdit.zone.id}
          rate={rateEdit.rate}
          nextPosition={nextPosition(rateEdit.zone.shipping_rates)}
          pickups={pickups.filter((p) => p.active)}
          currency={currency}
          onSaved={onChanged}
        />
      )}
    </Card>
  );
}
