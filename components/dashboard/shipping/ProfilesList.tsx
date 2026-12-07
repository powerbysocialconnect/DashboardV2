"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import type { ProfileRow } from "./shippingData";

function NameDialog({
  open,
  onOpenChange,
  title,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  initial: string;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Profiles let some products ship differently, for example bulky items.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Profile name" className="min-h-11" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="min-h-11"
            disabled={!name.trim() || saving}
            onClick={async () => {
              setSaving(true);
              await onSubmit(name.trim());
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

export function ProfilesList({
  supabase,
  storeId,
  profiles,
  counts,
  selectedId,
  onSelect,
  onChanged,
}: {
  supabase: SupabaseClient;
  storeId: string;
  profiles: ProfileRow[];
  counts: Record<string, number>;
  selectedId: string;
  onSelect: (id: string) => void;
  onChanged: () => void;
}) {
  const [dialog, setDialog] = useState<{ mode: "add" } | { mode: "rename"; profile: ProfileRow } | null>(null);

  const add = async (name: string) => {
    const { data, error } = await supabase
      .from("shipping_profiles")
      .insert({ store_id: storeId, name, is_default: false })
      .select("id")
      .single();
    if (error) return void toast.error("Could not add the profile");
    toast.success("Profile added");
    setDialog(null);
    onChanged();
    onSelect(data.id);
  };

  const rename = async (p: ProfileRow, name: string) => {
    const { error } = await supabase.from("shipping_profiles").update({ name, updated_at: new Date().toISOString() }).eq("id", p.id);
    if (error) return void toast.error("Could not rename the profile");
    setDialog(null);
    onChanged();
  };

  const makeDefault = async (p: ProfileRow) => {
    const current = profiles.find((x) => x.is_default);
    if (current) {
      const { error: e1 } = await supabase.from("shipping_profiles").update({ is_default: false }).eq("id", current.id);
      if (e1) return void toast.error("Could not change the default profile");
    }
    const { error } = await supabase.from("shipping_profiles").update({ is_default: true }).eq("id", p.id);
    if (error) {
      // Put the old default back so the store is never left without one.
      if (current) await supabase.from("shipping_profiles").update({ is_default: true }).eq("id", current.id);
      toast.error("Could not change the default profile");
      onChanged();
      return;
    }
    toast.success(`${p.name} is now the default`);
    onChanged();
  };

  const remove = async (p: ProfileRow) => {
    const { error } = await supabase.from("shipping_profiles").delete().eq("id", p.id);
    if (error) return void toast.error("Could not delete the profile");
    toast.success("Profile deleted");
    onSelect(profiles.find((x) => x.is_default)?.id ?? "");
    onChanged();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Shipping profiles</CardTitle>
          <CardDescription>Products use the default profile unless you pick another one on the product page.</CardDescription>
        </div>
        <Button className="min-h-11" onClick={() => setDialog({ mode: "add" })}>
          <Plus className="mr-2 h-4 w-4" />
          Add profile
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {profiles.map((p) => {
          const selected = p.id === selectedId;
          return (
            <div
              key={p.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${selected ? "border-foreground bg-muted/40" : ""}`}
            >
              <button type="button" onClick={() => onSelect(p.id)} className="min-h-11 min-w-0 flex-1 text-left" aria-pressed={selected}>
                <span className="break-words font-medium">{p.name}</span>
                {p.is_default && (
                  <Badge variant="secondary" className="ml-2">
                    Default
                  </Badge>
                )}
                <span className="block text-sm text-muted-foreground">
                  {counts[p.id] ?? 0} product{(counts[p.id] ?? 0) === 1 ? "" : "s"} · {p.shipping_zones.length} zone{p.shipping_zones.length === 1 ? "" : "s"}
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-1">
                {!p.is_default && (
                  <Button variant="outline" className="min-h-11" onClick={() => makeDefault(p)}>
                    Make default
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Rename ${p.name}`} onClick={() => setDialog({ mode: "rename", profile: p })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                {!p.is_default && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive hover:text-destructive" aria-label={`Delete ${p.name}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="w-[calc(100%-2rem)]">
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Its zones and rates are deleted. Products that use it move to the default profile.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                        <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => remove(p)}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
      {dialog?.mode === "add" && <NameDialog open onOpenChange={(o) => !o && setDialog(null)} title="Add profile" initial="" onSubmit={add} />}
      {dialog?.mode === "rename" && (
        <NameDialog open onOpenChange={(o) => !o && setDialog(null)} title="Rename profile" initial={dialog.profile.name} onSubmit={(n) => rename(dialog.profile, n)} />
      )}
    </Card>
  );
}
