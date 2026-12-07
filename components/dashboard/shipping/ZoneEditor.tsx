"use client";

import { useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MultiSelect } from "@/components/ui/multi-select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parsePostcodePatterns } from "@/lib/shipping/zones";
import { REGION_PRESETS, REST_OF_WORLD, STRIPE_SHIPPING_COUNTRIES, countryName } from "@/lib/shipping/countries";
import { browserLocale, type ZoneRow } from "./shippingData";

export function ZoneEditor({
  open,
  onOpenChange,
  supabase,
  profileId,
  zone,
  nextPosition,
  storeCountry,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supabase: SupabaseClient;
  profileId: string;
  zone: ZoneRow | null;
  nextPosition: number;
  storeCountry: string | null;
  onSaved: () => void;
}) {
  const locale = browserLocale();
  const [name, setName] = useState(zone?.name ?? "");
  const [countries, setCountries] = useState<string[]>(zone?.countries ?? []);
  const [patterns, setPatterns] = useState((zone?.postcode_patterns ?? []).join(", "));
  const [saving, setSaving] = useState(false);

  const options = useMemo(
    () =>
      STRIPE_SHIPPING_COUNTRIES.map((c) => ({ value: c, label: countryName(c, locale) })).sort((a, b) =>
        a.label.localeCompare(b.label, locale)
      ),
    [locale]
  );

  const isRestOfWorld = countries.includes(REST_OF_WORLD);
  const parsed = parsePostcodePatterns(isRestOfWorld ? "" : patterns);
  const patternError = !parsed.ok ? parsed.error : null;
  const canSave = name.trim().length > 0 && countries.length > 0 && !patternError;

  const pick = (codes: string[]) => {
    if (codes.includes(REST_OF_WORLD)) {
      setCountries([REST_OF_WORLD]);
      if (!name.trim()) setName("Rest of world");
      return;
    }
    setCountries((cur) => Array.from(new Set([...cur.filter((c) => c !== REST_OF_WORLD), ...codes])));
  };

  const quickPicks = [
    ...(storeCountry ? [{ id: "domestic", label: `Domestic (${countryName(storeCountry, locale)})`, countries: [storeCountry] }] : []),
    ...REGION_PRESETS,
  ];

  const save = async () => {
    if (!parsed.ok || !canSave) return;
    setSaving(true);
    const row = { name: name.trim(), countries, postcode_patterns: isRestOfWorld ? [] : parsed.patterns };
    const { error } = zone
      ? await supabase.from("shipping_zones").update({ ...row, updated_at: new Date().toISOString() }).eq("id", zone.id)
      : await supabase.from("shipping_zones").insert({ ...row, profile_id: profileId, position: nextPosition });
    setSaving(false);
    if (error) {
      toast.error("Could not save the zone");
      return;
    }
    toast.success(zone ? "Zone updated" : "Zone added");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{zone ? "Edit zone" : "Add zone"}</DialogTitle>
          <DialogDescription>A zone is a group of countries that share the same delivery options.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="zone-name">Zone name</Label>
            <Input
              id="zone-name"
              className="min-h-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Domestic, Europe"
            />
          </div>
          <div className="space-y-2">
            <Label>Countries</Label>
            <div className="flex flex-wrap gap-2">
              {quickPicks.map((p) => (
                <Button key={p.id} type="button" variant="outline" className="min-h-11" onClick={() => pick(p.countries)}>
                  {p.label}
                </Button>
              ))}
            </div>
            {isRestOfWorld ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="font-medium">All other countries</p>
                  <p className="text-sm text-muted-foreground">Any country that no other zone in this profile covers.</p>
                </div>
                <Button type="button" variant="ghost" className="min-h-11" onClick={() => setCountries([])}>
                  Choose countries instead
                </Button>
              </div>
            ) : (
              <MultiSelect
                className="[&_.flex-wrap>div]:max-w-full [&_input]:min-w-0"
                options={options}
                selected={countries}
                onChange={setCountries}
                placeholder="Select countries"
              />
            )}
          </div>
          {!isRestOfWorld && (
            <div className="space-y-2">
              <Label htmlFor="zone-postcodes">Postcodes / ZIP codes (optional)</Label>
              <Textarea
                id="zone-postcodes"
                rows={3}
                value={patterns}
                onChange={(e) => setPatterns(e.target.value)}
                placeholder="e.g. SW1, 10001-10299, 75001-75020"
                aria-invalid={Boolean(patternError)}
              />
              <p className="text-xs text-muted-foreground">Leave empty to cover the whole country. Use prefixes or ranges.</p>
              {patternError && <p className="text-sm font-medium text-destructive">{patternError}</p>}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="min-h-11" onClick={save} disabled={!canSave || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save zone
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
