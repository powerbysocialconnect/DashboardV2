"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import type { StallCategoryRow } from "@/lib/stalls/categories";
import { readStallPreset } from "@/lib/stalls/itemPresets";
import { StallAddItemForm, type StallSavedItem } from "@/components/stalls/StallAddItemForm";
import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";

type ItemsData = {
  items: StallSavedItem[];
  itemCount: number;
  pinnedCount: number;
  categories: StallCategoryRow[];
};

/** Add an item, or edit one with ?item=<id>. */
function ItemScreen() {
  const stall = useActiveStall();
  const itemId = useSearchParams()?.get("item");
  const { data, error, reload } = useStallData<ItemsData>(stall.id, "stall-items");
  if (!data) return <StallLoadState error={error} onRetry={reload} />;
  const item = itemId ? data.items.find((row) => row.id === itemId) : undefined;
  if (itemId && !item) {
    return <StallLoadState error="We could not find that item. It may have been deleted." onRetry={reload} />;
  }
  const newest = [...data.items].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))[0];
  const lastPreset = readStallPreset(newest?.item_preset) ?? undefined;
  return (
    <StallAddItemForm
      key={item?.id ?? "new"}
      storeId={stall.id}
      stallName={stall.name}
      planName={stall.planName}
      unlimitedItems={stall.unlimitedItems === true}
      itemRoom={stall.itemRoom}
      buyerProtection={stall.buyerProtection !== false}
      existingItemCount={data.itemCount}
      existingPinnedCount={data.pinnedCount}
      categories={data.categories.map((c) => c.name)}
      categoryRows={data.categories}
      item={item}
      currency={stall.currency ?? "GBP"}
      lastPreset={lastPreset}
    />
  );
}

export default function StallAddItemPage() {
  return (
    <Suspense fallback={null}>
      <ItemScreen />
    </Suspense>
  );
}
