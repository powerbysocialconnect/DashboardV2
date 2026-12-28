"use client";

import { useCallback, useEffect, useState } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Store } from "@/types/database";
import { SortableList } from "@/components/dashboard/products/SortableList";
import {
  loadStoreAttributes,
  type AttributeDisplay,
  type StoreAttribute,
  type StoreAttributeValue,
} from "@/components/dashboard/products/variantsData";

const DISPLAY_LABELS: Record<AttributeDisplay, string> = {
  buttons: "Buttons",
  dropdown: "Dropdown",
  swatch: "Colour swatches",
};

const HEX = /^#[0-9A-Fa-f]{6}$/;
const isDuplicate = (error: { code?: string } | null) => error?.code === "23505";
const nextPos = (items: { position: number }[]) => (items.length ? Math.max(...items.map((i) => i.position)) + 1 : 0);

function ValueRow({
  supabase,
  attribute,
  value,
  handle,
  onChanged,
}: {
  supabase: SupabaseClient;
  attribute: StoreAttribute;
  value: StoreAttributeValue;
  handle: React.ReactNode;
  onChanged: () => void;
}) {
  const [text, setText] = useState(value.value);
  const [hex, setHex] = useState(value.swatch_hex || "");
  const [image, setImage] = useState(value.image_url || "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    setText(value.value);
    setHex(value.swatch_hex || "");
    setImage(value.image_url || "");
  }, [value]);

  const save = async (patch: Partial<StoreAttributeValue>) => {
    const { error } = await supabase.from("store_attribute_values").update(patch).eq("id", value.id);
    if (error) {
      toast.error(isDuplicate(error) ? `${attribute.name} already has that value.` : "Could not save the value");
      onChanged();
      return;
    }
    onChanged();
  };

  const remove = async () => {
    setConfirmDelete(false);
    const { error } = await supabase.from("store_attribute_values").delete().eq("id", value.id);
    if (error) toast.error("Could not delete the value");
    onChanged();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      {handle}
      <Input
        aria-label="Value name"
        className="min-h-11 min-w-0 flex-1 basis-32"
        maxLength={60}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() && text.trim() !== value.value ? save({ value: text.trim() }) : setText(value.value)}
      />
      {attribute.display === "swatch" && (
        <>
          <input
            type="color"
            aria-label={`Colour for ${value.value}`}
            className="h-11 w-11 shrink-0 cursor-pointer rounded border p-1"
            value={HEX.test(hex) ? hex : "#000000"}
            onChange={(e) => setHex(e.target.value)}
            onBlur={() => hex !== (value.swatch_hex || "") && save({ swatch_hex: HEX.test(hex) ? hex.toUpperCase() : null })}
          />
          <Input
            aria-label={`Hex colour for ${value.value}`}
            className="min-h-11 w-28"
            placeholder="#RRGGBB"
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            onBlur={() => {
              if (hex === (value.swatch_hex || "")) return;
              if (hex && !HEX.test(hex)) {
                toast.error("Use a colour like #1A2B3C");
                setHex(value.swatch_hex || "");
                return;
              }
              save({ swatch_hex: hex ? hex.toUpperCase() : null });
            }}
          />
          <Input
            aria-label={`Swatch image URL for ${value.value}`}
            className="min-h-11 min-w-0 flex-1 basis-48"
            placeholder="Or an image URL (https://…)"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            onBlur={() => {
              if (image === (value.image_url || "")) return;
              if (image && !/^https:\/\//.test(image)) {
                toast.error("Image links must start with https://");
                setImage(value.image_url || "");
                return;
              }
              save({ image_url: image || null });
            }}
          />
        </>
      )}
      <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Delete ${value.value}`} onClick={() => setConfirmDelete(true)}>
        <X className="h-4 w-4" />
      </Button>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {value.value}?</AlertDialogTitle>
            <AlertDialogDescription>
              It is removed from {attribute.name}. Products that use it keep the value as their own option; it just stops being linked.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AttributeCard({
  supabase,
  attribute,
  onChanged,
}: {
  supabase: SupabaseClient;
  attribute: StoreAttribute;
  onChanged: () => void;
}) {
  const [name, setName] = useState(attribute.name);
  const [values, setValues] = useState(attribute.values);
  const [newValue, setNewValue] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setName(attribute.name);
    setValues(attribute.values);
  }, [attribute]);

  const update = async (patch: Partial<StoreAttribute>) => {
    const { error } = await supabase.from("store_attributes").update(patch).eq("id", attribute.id);
    if (error) toast.error(isDuplicate(error) ? "You already have an attribute with that name." : "Could not save the attribute");
    onChanged();
  };

  const addValue = async () => {
    const v = newValue.trim();
    if (!v) return;
    const { error } = await supabase
      .from("store_attribute_values")
      .insert({ attribute_id: attribute.id, value: v, position: nextPos(values) });
    if (error) {
      toast.error(isDuplicate(error) ? `${attribute.name} already has ${v}.` : "Could not add the value");
      return;
    }
    setNewValue("");
    onChanged();
  };

  const reorder = async (next: StoreAttributeValue[]) => {
    const positioned = next.map((v, i) => ({ ...v, position: i }));
    setValues(positioned);
    const changed = positioned.filter((v) => values.find((x) => x.id === v.id)?.position !== v.position);
    const results = await Promise.all(
      changed.map((v) => supabase.from("store_attribute_values").update({ position: v.position }).eq("id", v.id))
    );
    if (results.some((r) => r.error)) toast.error("Could not save the new order");
    onChanged();
  };

  const remove = async () => {
    setConfirm(false);
    const { error } = await supabase.from("store_attributes").delete().eq("id", attribute.id);
    if (error) {
      toast.error("Could not delete the attribute");
      return;
    }
    toast.success(`${attribute.name} deleted`);
    onChanged();
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Attribute name"
            className="min-h-11 min-w-0 flex-1 basis-40 font-medium"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => (name.trim() && name.trim() !== attribute.name ? update({ name: name.trim() }) : setName(attribute.name))}
          />
          <Select value={attribute.display} onValueChange={(d) => update({ display: d as AttributeDisplay })}>
            <SelectTrigger className="min-h-11 w-auto min-w-40" aria-label={`How ${attribute.name} is shown`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(DISPLAY_LABELS) as AttributeDisplay[]).map((d) => (
                <SelectItem key={d} value={d}>
                  {DISPLAY_LABELS[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="ghost" size="icon" className="h-11 w-11 text-destructive" aria-label={`Delete ${attribute.name}`} onClick={() => setConfirm(true)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {values.length === 0 ? (
          <p className="text-sm text-muted-foreground">No values yet.</p>
        ) : (
          <SortableList
            items={values}
            getKey={(v) => v.id}
            label={(v) => `Move ${v.value}`}
            onReorder={reorder}
            renderItem={(v, _i, handle) => (
              <ValueRow supabase={supabase} attribute={attribute} value={v} handle={handle} onChanged={onChanged} />
            )}
          />
        )}
        <div className="flex gap-2">
          <Input
            aria-label={`Add a value to ${attribute.name}`}
            placeholder={attribute.display === "swatch" ? "Add a colour, e.g. Clay" : "Add a value, e.g. Small"}
            className="min-h-11 min-w-0 flex-1"
            maxLength={60}
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addValue();
              }
            }}
          />
          <Button type="button" variant="outline" className="min-h-11" onClick={addValue}>
            Add
          </Button>
        </div>
      </CardContent>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="w-[calc(100%-2rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {attribute.name}?</AlertDialogTitle>
            <AlertDialogDescription>Products keep their options; they just stop being linked.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export default function AttributesPage() {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [attributes, setAttributes] = useState<StoreAttribute[]>([]);
  const [newName, setNewName] = useState("");
  const [newDisplay, setNewDisplay] = useState<AttributeDisplay>("buttons");
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const reload = useCallback(
    async (storeId: string) => {
      try {
        setAttributes(await loadStoreAttributes(supabase, storeId));
      } catch {
        toast.error("Could not load attributes");
      }
    },
    [supabase]
  );

  useEffect(() => {
    (async () => {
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
      if (!stores?.length) {
        router.push("/login");
        return;
      }
      setStore(stores[0] as Store);
      await reload(stores[0].id);
      setLoading(false);
    })();
  }, [supabase, router, reload]);

  const add = async () => {
    if (!store || !newName.trim()) return;
    setAdding(true);
    const { error } = await supabase
      .from("store_attributes")
      .insert({ store_id: store.id, name: newName.trim(), display: newDisplay, position: nextPos(attributes) });
    setAdding(false);
    if (error) {
      toast.error(isDuplicate(error) ? "You already have an attribute with that name." : "Could not add the attribute");
      return;
    }
    setNewName("");
    toast.success("Attribute added");
    reload(store.id);
  };

  if (loading || !store) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" asChild>
          <Link href="/dashboard/products" data-own-back aria-label="Back to products">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight">Attributes</h1>
          <p className="text-sm text-muted-foreground">Reusable options like colour and size. Pick them when you set up a product&apos;s variants.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Add an attribute</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-48 space-y-2">
            <Label htmlFor="attr-name">Name</Label>
            <Input
              id="attr-name"
              className="min-h-11"
              maxLength={60}
              placeholder="e.g. Colour"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="attr-display">Show as</Label>
            <Select value={newDisplay} onValueChange={(d) => setNewDisplay(d as AttributeDisplay)}>
              <SelectTrigger id="attr-display" className="min-h-11 min-w-40" aria-label="Show as">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(DISPLAY_LABELS) as AttributeDisplay[]).map((d) => (
                  <SelectItem key={d} value={d}>
                    {DISPLAY_LABELS[d]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="min-h-11" onClick={add} disabled={adding || !newName.trim()}>
            {adding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            Add attribute
          </Button>
        </CardContent>
      </Card>

      {attributes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No attributes yet. Add Colour or Size to reuse them across products.</p>
      ) : (
        attributes.map((a) => <AttributeCard key={a.id} supabase={supabase} attribute={a} onChanged={() => reload(store.id)} />)
      )}
    </div>
  );
}
