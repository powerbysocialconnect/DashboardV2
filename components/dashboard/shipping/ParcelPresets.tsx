"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ParcelRow } from "./shippingData";

function ParcelDialog({
  supabase,
  storeId,
  parcel,
  existingDefault,
  onClose,
  onSaved,
}: {
  supabase: SupabaseClient;
  storeId: string;
  parcel: ParcelRow | null;
  existingDefault: ParcelRow | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(parcel?.name ?? "");
  const [l, setL] = useState(parcel ? String(parcel.length_cm) : "");
  const [w, setW] = useState(parcel ? String(parcel.width_cm) : "");
  const [h, setH] = useState(parcel ? String(parcel.height_cm) : "");
  const [kg, setKg] = useState(parcel ? String(parcel.weight_kg) : "0");
  const [isDefault, setIsDefault] = useState(parcel?.is_default ?? false);
  const [saving, setSaving] = useState(false);

  const valid = name.trim() && Number(l) > 0 && Number(w) > 0 && Number(h) > 0 && Number(kg) >= 0;

  const save = async () => {
    setSaving(true);
    if (isDefault && existingDefault && existingDefault.id !== parcel?.id) {
      await supabase.from("parcel_presets").update({ is_default: false }).eq("id", existingDefault.id);
    }
    const row = { name: name.trim(), length_cm: Number(l), width_cm: Number(w), height_cm: Number(h), weight_kg: Number(kg || 0), is_default: isDefault };
    const { error } = parcel
      ? await supabase.from("parcel_presets").update(row).eq("id", parcel.id)
      : await supabase.from("parcel_presets").insert({ ...row, store_id: storeId });
    setSaving(false);
    if (error) return void toast.error("Could not save the parcel preset");
    toast.success("Parcel preset saved");
    onClose();
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{parcel ? "Edit parcel preset" : "Add parcel preset"}</DialogTitle>
          <DialogDescription>A box size you pack with often. Products can point to one.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pp-name">Name</Label>
            <Input id="pp-name" className="min-h-11" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Small box" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Length (cm)", l, setL, "pp-l"],
              ["Width (cm)", w, setW, "pp-w"],
              ["Height (cm)", h, setH, "pp-h"],
            ].map(([label, val, set, id]: any) => (
              <div key={id} className="space-y-2">
                <Label htmlFor={id}>{label}</Label>
                <Input id={id} type="number" min="0" step="0.1" className="min-h-11" value={val} onChange={(e) => set(e.target.value)} />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="pp-kg">Empty box weight (kg)</Label>
            <Input id="pp-kg" type="number" min="0" step="0.001" className="min-h-11" value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-4 rounded-lg border p-3">
            <Label htmlFor="pp-default">Default preset</Label>
            <Switch id="pp-default" checked={isDefault} onCheckedChange={setIsDefault} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="min-h-11" disabled={!valid || saving} onClick={save}>
            Save preset
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ParcelPresets({
  supabase,
  storeId,
  parcels,
  onChanged,
}: {
  supabase: SupabaseClient;
  storeId: string;
  parcels: ParcelRow[];
  onChanged: () => void;
}) {
  const [edit, setEdit] = useState<{ parcel: ParcelRow | null } | null>(null);

  const remove = async (p: ParcelRow) => {
    const { error } = await supabase.from("parcel_presets").delete().eq("id", p.id);
    if (error) return void toast.error("Could not delete the preset");
    toast.success("Preset deleted");
    onChanged();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Parcel presets</CardTitle>
          <CardDescription>Box sizes for your products.</CardDescription>
        </div>
        <Button className="min-h-11" onClick={() => setEdit({ parcel: null })}>
          <Plus className="mr-2 h-4 w-4" />
          Add preset
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {parcels.length === 0 && <p className="text-sm text-muted-foreground">No parcel presets yet.</p>}
        {parcels.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
            <div className="min-w-0">
              <div className="break-words font-medium">
                {p.name}
                {p.is_default && (
                  <Badge variant="secondary" className="ml-2">
                    Default
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {p.length_cm} × {p.width_cm} × {p.height_cm} cm · {p.weight_kg} kg empty
              </p>
            </div>
            <div className="flex items-center">
              <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Edit ${p.name}`} onClick={() => setEdit({ parcel: p })}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive hover:text-destructive" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
      {edit && (
        <ParcelDialog
          key={edit.parcel?.id ?? "new"}
          supabase={supabase}
          storeId={storeId}
          parcel={edit.parcel}
          existingDefault={parcels.find((p) => p.is_default)}
          onClose={() => setEdit(null)}
          onSaved={onChanged}
        />
      )}
    </Card>
  );
}
