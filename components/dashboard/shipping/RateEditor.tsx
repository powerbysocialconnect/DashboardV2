"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RATE_KIND_LABELS, type PickupRow, type RateRow } from "./shippingData";

const KINDS = Object.keys(RATE_KIND_LABELS) as RateRow["kind"][];

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export function RateEditor({
  open,
  onOpenChange,
  supabase,
  zoneId,
  rate,
  nextPosition,
  pickups,
  currency,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supabase: SupabaseClient;
  zoneId: string;
  rate: RateRow | null;
  nextPosition: number;
  pickups: PickupRow[];
  currency: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState(rate?.name ?? "");
  const [kind, setKind] = useState<RateRow["kind"]>(rate?.kind ?? "flat");
  const [amount, setAmount] = useState(str(rate?.amount ?? 0));
  const [min, setMin] = useState(str(rate?.min_value));
  const [max, setMax] = useState(str(rate?.max_value));
  const [freeOver, setFreeOver] = useState(str(rate?.free_over_amount));
  const [days, setDays] = useState(rate?.estimated_days ?? "");
  const [pickupId, setPickupId] = useState(rate?.pickup_location_id ?? "");
  const [active, setActive] = useState(rate?.active ?? true);
  const [saving, setSaving] = useState(false);

  const amountFixed = kind === "free_over" || kind === "pickup";
  const needsRange = kind === "weight" || kind === "price";
  const unit = kind === "weight" ? "kg" : currency;

  let error: string | null = null;
  if (!name.trim()) error = "Give the rate a name";
  else if (!amountFixed && (amount === "" || Number(amount) < 0)) error = "Enter an amount of 0 or more";
  else if (kind === "free_over" && (freeOver === "" || Number(freeOver) < 0)) error = "Enter the order value for free shipping";
  else if (needsRange && min !== "" && max !== "" && Number(max) <= Number(min)) error = "The maximum must be higher than the minimum";
  else if (kind === "pickup" && !pickupId) error = "Choose a pickup location";

  const save = async () => {
    if (error) return;
    setSaving(true);
    const row = {
      name: name.trim(),
      kind,
      amount: amountFixed ? 0 : Number(amount),
      min_value: needsRange && min !== "" ? Number(min) : null,
      max_value: needsRange && max !== "" ? Number(max) : null,
      free_over_amount: kind === "free_over" ? Number(freeOver) : null,
      estimated_days: days.trim() || null,
      pickup_location_id: kind === "pickup" ? pickupId : null,
      active,
    };
    const { error: dbError } = rate
      ? await supabase.from("shipping_rates").update({ ...row, updated_at: new Date().toISOString() }).eq("id", rate.id)
      : await supabase.from("shipping_rates").insert({ ...row, zone_id: zoneId, position: nextPosition });
    setSaving(false);
    if (dbError) {
      toast.error("Could not save the rate");
      return;
    }
    toast.success(rate ? "Rate updated" : "Rate added");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{rate ? "Edit rate" : "Add rate"}</DialogTitle>
          <DialogDescription>Shoppers in this zone see every active rate that fits their order.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="rate-name">Rate name</Label>
            <Input id="rate-name" className="min-h-11" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Standard delivery" />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as RateRow["kind"])}>
              <SelectTrigger className="min-h-11" aria-label="Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {RATE_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {needsRange && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="rate-min">Minimum ({unit})</Label>
                <Input id="rate-min" type="number" min="0" step="any" className="min-h-11" value={min} onChange={(e) => setMin(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rate-max">Maximum ({unit})</Label>
                <Input id="rate-max" type="number" min="0" step="any" className="min-h-11" value={max} onChange={(e) => setMax(e.target.value)} placeholder="No limit" />
              </div>
            </div>
          )}

          {kind === "free_over" && (
            <div className="space-y-2">
              <Label htmlFor="rate-free-over">Free shipping when the order is over ({currency})</Label>
              <Input id="rate-free-over" type="number" min="0" step="0.01" className="min-h-11" value={freeOver} onChange={(e) => setFreeOver(e.target.value)} />
            </div>
          )}

          {kind === "pickup" && (
            <div className="space-y-2">
              <Label>Pickup location</Label>
              {pickups.length === 0 ? (
                <p className="text-sm text-muted-foreground">Add a pickup location first, further down this page.</p>
              ) : (
                <Select value={pickupId} onValueChange={setPickupId}>
                  <SelectTrigger className="min-h-11" aria-label="Pickup location">
                    <SelectValue placeholder="Choose a location" />
                  </SelectTrigger>
                  <SelectContent>
                    {pickups.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {!amountFixed && (
            <div className="space-y-2">
              <Label htmlFor="rate-amount">Amount ({currency})</Label>
              <Input id="rate-amount" type="number" min="0" step="0.01" className="min-h-11" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="rate-days">Estimated delivery time</Label>
            <Input id="rate-days" className="min-h-11" value={days} onChange={(e) => setDays(e.target.value)} placeholder="e.g. 3-5 working days" maxLength={80} />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-4 rounded-lg border p-3">
            <Label htmlFor="rate-active">Active</Label>
            <Switch id="rate-active" checked={active} onCheckedChange={setActive} />
          </div>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="min-h-11" onClick={save} disabled={Boolean(error) || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save rate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
