"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PickupRow } from "./shippingData";
import { CountrySelect } from "./CountrySelect";

function PickupDialog({
  supabase,
  storeId,
  pickup,
  storeCountry,
  onClose,
  onSaved,
}: {
  supabase: SupabaseClient;
  storeId: string;
  pickup: PickupRow | null;
  storeCountry: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(pickup?.name ?? "");
  const [line1, setLine1] = useState(pickup?.address?.line1 ?? "");
  const [city, setCity] = useState(pickup?.address?.city ?? "");
  const [postcode, setPostcode] = useState(pickup?.address?.postcode ?? "");
  const [country, setCountry] = useState(pickup?.address?.country || storeCountry || "");
  const [instructions, setInstructions] = useState(pickup?.instructions ?? "");
  const [active, setActive] = useState(pickup?.active ?? true);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const row = {
      name: name.trim(),
      address: { line1: line1.trim(), city: city.trim(), postcode: postcode.trim(), country: country.trim().toUpperCase() },
      instructions: instructions.trim() || null,
      active,
    };
    const { error } = pickup
      ? await supabase.from("pickup_locations").update({ ...row, updated_at: new Date().toISOString() }).eq("id", pickup.id)
      : await supabase.from("pickup_locations").insert({ ...row, store_id: storeId });
    setSaving(false);
    if (error) return void toast.error("Could not save the pickup location");
    toast.success("Pickup location saved");
    onClose();
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{pickup ? "Edit pickup location" : "Add pickup location"}</DialogTitle>
          <DialogDescription>Shoppers can collect their order here. Add it to a zone as a pickup rate.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pk-name">Name</Label>
            <Input id="pk-name" className="min-h-11" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pk-line1">Address line 1</Label>
            <Input id="pk-line1" className="min-h-11" value={line1} onChange={(e) => setLine1(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="pk-city">City</Label>
              <Input id="pk-city" className="min-h-11" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pk-postcode">Postcode / ZIP</Label>
              <Input id="pk-postcode" className="min-h-11" value={postcode} onChange={(e) => setPostcode(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pk-country">Country</Label>
            <CountrySelect id="pk-country" value={country} onChange={setCountry} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pk-instr">Pickup instructions</Label>
            <Textarea id="pk-instr" rows={3} maxLength={500} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Opening hours, where to ring, what to bring" />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-4 rounded-lg border p-3">
            <Label htmlFor="pk-active">Active</Label>
            <Switch id="pk-active" checked={active} onCheckedChange={setActive} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="min-h-11" disabled={!name.trim() || !country || saving} onClick={save}>
            Save location
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PickupLocations({
  supabase,
  storeId,
  pickups,
  storeCountry,
  onChanged,
}: {
  supabase: SupabaseClient;
  storeId: string;
  pickups: PickupRow[];
  storeCountry: string | null;
  onChanged: () => void;
}) {
  const [edit, setEdit] = useState<{ pickup: PickupRow | null } | null>(null);

  const remove = async (p: PickupRow) => {
    const { error } = await supabase.from("pickup_locations").delete().eq("id", p.id);
    if (error) return void toast.error("Could not delete the location");
    toast.success("Location deleted");
    onChanged();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Pickup locations</CardTitle>
          <CardDescription>Places where shoppers can collect orders.</CardDescription>
        </div>
        <Button className="min-h-11" onClick={() => setEdit({ pickup: null })}>
          <Plus className="mr-2 h-4 w-4" />
          Add location
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {pickups.length === 0 && <p className="text-sm text-muted-foreground">No pickup locations yet.</p>}
        {pickups.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
            <div className="min-w-0">
              <div className="break-words font-medium">
                {p.name}
                {!p.active && (
                  <Badge variant="secondary" className="ml-2">
                    Off
                  </Badge>
                )}
              </div>
              <p className="break-words text-sm text-muted-foreground">
                {[p.address?.line1, p.address?.city, p.address?.postcode].filter(Boolean).join(", ") || "No address"}
              </p>
            </div>
            <div className="flex items-center">
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Edit ${p.name}`} onClick={() => setEdit({ pickup: p })}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive hover:text-destructive" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
      {edit && <PickupDialog key={edit.pickup?.id ?? "new"} supabase={supabase} storeId={storeId} pickup={edit.pickup} storeCountry={storeCountry} onClose={() => setEdit(null)} onSaved={onChanged} />}
    </Card>
  );
}
