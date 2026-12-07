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
import { countryOptions, UK_AND_IRELAND } from "./countries";
import type { ZoneRow } from "./shippingData";

export function ZoneEditor({
  open,
  onOpenChange,
  supabase,
  profileId,
  zone,
  nextPosition,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supabase: SupabaseClient;
  profileId: string;
  zone: ZoneRow | null;
  nextPosition: number;
  onSaved: () => void;
}) {
  const [name, setName] = useState(zone?.name ?? "");
  const [countries, setCountries] = useState<string[]>(zone?.countries ?? []);
  const [patterns, setPatterns] = useState((zone?.postcode_patterns ?? []).join(", "));
  const [saving, setSaving] = useState(false);
  const options = useMemo(() => countryOptions(), []);

  const parsed = parsePostcodePatterns(patterns);
  const patternError = !parsed.ok ? parsed.error : null;
  const canSave = name.trim().length > 0 && countries.length > 0 && !patternError;

  const save = async () => {
    if (!parsed.ok || !canSave) return;
    setSaving(true);
    const row = { name: name.trim(), countries, postcode_patterns: parsed.patterns };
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
            <Input id="zone-name" className="min-h-11" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. UK & Ireland" />
          </div>
          <div className="space-y-2">
            <Label>Countries</Label>
            <MultiSelect
              className="[&_.flex-wrap>div]:max-w-full [&_input]:min-w-0"
              options={options}
              selected={countries}
              onChange={setCountries}
              placeholder="Select countries"
            />
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setCountries(Array.from(new Set([...countries, ...UK_AND_IRELAND])))}
            >
              UK &amp; Ireland
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="zone-postcodes">Postcodes (optional)</Label>
            <Textarea
              id="zone-postcodes"
              rows={3}
              value={patterns}
              onChange={(e) => setPatterns(e.target.value)}
              placeholder="SW1, EC1, BT1-BT99"
              aria-invalid={Boolean(patternError)}
            />
            <p className="text-xs text-muted-foreground">Leave empty to cover the whole country. Use prefixes (SW1) or ranges (BT1-BT99).</p>
            {patternError && <p className="text-sm font-medium text-destructive">{patternError}</p>}
          </div>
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
