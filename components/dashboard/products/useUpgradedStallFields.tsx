"use client";

/**
 * Product editor extras for a store that was a stall: the download file (Stall Pro had downloads),
 * pinning (Plus and Pro) and, while postage still follows the stall's rule, the item's own postage price.
 */
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ui } from "@/components/dashboard/dashboard-shell";
import { STALL_DIGITAL_BUCKET } from "@/lib/stalls/moneyRules";
import { getStallPlanLimits, readStallUpgrade } from "@/lib/stalls/plans";

const MAX_FILE_BYTES = 100 * 1024 * 1024;

type Row = {
  id?: string;
  pinned?: boolean | null;
  digital_file_path?: string | null;
  digital_file_name?: string | null;
  digital_file_size?: number | null;
  postage_price?: number | string | null;
  free_postage?: boolean | null;
};

export function useUpgradedStallFields(
  supabase: SupabaseClient,
  store: { id: string } | null,
  row?: Row | null
) {
  const upgraded = readStallUpgrade(store as Parameters<typeof readStallUpgrade>[0]);
  const limits = upgraded ? getStallPlanLimits(upgraded.plan) : null;
  const downloads = Boolean(limits?.allowDigitalDownloads);
  // With courier services saved on the stall, those set the price and the item's own is not used.
  const services = (store as { stall_shipping_config?: { services?: unknown[] } | null } | null)?.stall_shipping_config?.services;
  const itemPostage = Boolean(upgraded?.stallPostage) && !(Array.isArray(services) && services.length > 0);
  const freeChoice = Boolean(upgraded?.stallPostage && limits?.freePostageRules);

  const [file, setFile] = useState<{ path: string; name: string; size: number | null } | null>(null);
  const [postage, setPostage] = useState("");
  const [free, setFree] = useState(false);
  const maxPinned = limits?.maxPinnedItems ?? 0;
  const [pinned, setPinned] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState("");
  const [pinProblem, setPinProblem] = useState("");

  // Fill the fields once the saved product arrives.
  const [loaded, setLoaded] = useState<Row | null>(null);
  if (row && row !== loaded) {
    setLoaded(row);
    setFile(
      row.digital_file_path
        ? { path: row.digital_file_path, name: row.digital_file_name || "Download file", size: row.digital_file_size ?? null }
        : null
    );
    setPostage(Number(row.postage_price) > 0 ? Number(row.postage_price).toFixed(2) : "");
    setFree(row.free_postage === true);
    setPinned(row.pinned === true);
  }

  const pin = async (on: boolean) => {
    setPinProblem("");
    setPinned(on); // tick at once, and take it back if the pins are full
    if (!on || !store) return;
    let others = supabase.from("products").select("id", { count: "exact", head: true }).eq("store_id", store.id).eq("pinned", true).not("is_demo", "is", true);
    if (row?.id) others = others.neq("id", row.id);
    const { count, error } = await others;
    if (!error && count !== null && count < maxPinned) return;
    setPinned(false);
    setPinProblem(error || count === null ? "We could not check your pinned items. Try again." : `All ${maxPinned} pins are used. Unpin an item first.`);
  };

  const upload = async (picked: File) => {
    if (!store) return;
    setProblem("");
    if (picked.size > MAX_FILE_BYTES) {
      setProblem("That file is over 100 MB. Choose a smaller one.");
      return;
    }
    setUploading(true);
    const safe = picked.name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/\.{2,}/g, ".").slice(-120) || "download";
    const path = `${store.id}/${crypto.randomUUID()}/${safe}`;
    const { error } = await supabase.storage.from(STALL_DIGITAL_BUCKET).upload(path, picked);
    setUploading(false);
    if (error) {
      setProblem("The file did not upload. Try again.");
      return;
    }
    // The old file is kept in storage; buyers always get the one saved on the product.
    setFile({ path, name: picked.name.slice(0, 200), size: picked.size });
  };

  /** Spread into the product insert or update. Empty for every store that was never a stall. */
  const columns = (productType: string | undefined) => {
    const digital = productType === "digital";
    const price = Number(postage);
    return {
      ...(maxPinned > 0 ? { pinned } : {}),
      ...(downloads
        ? {
            item_type: digital ? "digital" : "physical",
            digital_file_path: file?.path ?? null,
            digital_file_name: file?.name ?? null,
            digital_file_size: file?.size ?? null,
          }
        : {}),
      ...(itemPostage && !digital ? { postage_price: Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : 0 } : {}),
      ...(freeChoice && !digital ? { free_postage: free } : {}),
    };
  };

  const pinCard = () =>
    maxPinned > 0 ? (
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>Pinned item</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={pinned} onChange={(e) => void pin(e.target.checked)} />
            Pin to the top of your store
          </label>
          <p className={`text-xs ${ui.muted}`}>Up to {maxPinned} pinned items. Save the product to keep the change.</p>
          {pinProblem ? <p role="alert" className="text-sm text-destructive">{pinProblem}</p> : null}
        </CardContent>
      </Card>
    ) : null;

  const card = (productType: string | undefined) => {
    const digital = productType === "digital";
    const showFile = downloads && digital;
    const showPostage = !digital && (itemPostage || freeChoice);
    if (!showFile && !showPostage) return null;
    return (
      <Card className={ui.panel}>
        <CardHeader>
          <CardTitle className={ui.subheading}>{showFile ? "Download file" : "Item postage"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {showFile ? (
            <>
              {file ? (
                <p className="break-all text-sm">{file.name}</p>
              ) : (
                <p className={`text-sm ${ui.muted}`}>No file yet. Buyers cannot pay for this until you add one.</p>
              )}
              <label className="block">
                <span className={ui.label}>{file ? "Replace file" : "Add file"}</span>
                <input
                  type="file"
                  disabled={uploading}
                  className="mt-1 block min-h-11 w-full text-sm"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked) void upload(picked);
                  }}
                />
              </label>
              <p className={`text-xs ${ui.muted}`}>
                {uploading ? "Uploading..." : "Up to 100 MB. Save the product to keep the change."}
              </p>
              {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
            </>
          ) : (
            <>
              {itemPostage ? (
                <label className="block">
                  <span className={ui.label}>Postage price</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className={ui.input}
                    value={postage}
                    onChange={(e) => setPostage(e.target.value)}
                  />
                </label>
              ) : null}
              {freeChoice ? (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
                  Free postage on this item
                </label>
              ) : null}
              <p className={`text-xs ${ui.muted}`}>
                {itemPostage
                  ? "A bag pays the dearest item's postage, as on your stall."
                  : "Postage works as it did on your stall."}{" "}
                This ends if you set your own rates under Shipping.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    );
  };

  return {
    card: (productType: string | undefined) => (
      <>
        {card(productType)}
        {pinCard()}
      </>
    ),
    columns,
    uploading,
  };
}
