"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { StallPhotos } from "@/components/stalls/StallPhotos";
import { PlanBadge, StallMessage, StallPageHead, UpgradeLink } from "@/components/stalls/StallDashboardShell";
import { useDraft } from "@/components/stalls/useDraft";
import { DIGITAL_NOT_READY, STALL_ITEM_CONDITIONS } from "@/lib/stalls/itemInput";
import {
  buildStallCategoryTree,
  splitCategorySelection,
  type StallCategoryRow,
} from "@/lib/stalls/categories";
import { getPinActionState, getStallPlanLimits } from "@/lib/stalls/plans";
import { currencySymbol, formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import {
  calculateSingleItemTotals,
  poundsToPence,
  stallHeadlinePrice,
  stallPostageLabel,
} from "@/lib/stalls/pricing";

/** One row from GET /api/dashboard/stores/[id]/stall-items. */
export interface StallSavedItem {
  id: string;
  name: string;
  price: number;
  compare_at_price: number | null;
  category: string | null;
  category_id?: string | null;
  description: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  stock: number;
  status: string;
  condition: string | null;
  size_label: string | null;
  sizes: string[] | null;
  colors: string[] | null;
  item_type: string | null;
  one_of_one: boolean | null;
  accept_offers: boolean | null;
  pinned: boolean | null;
  postage_price: number | null;
  postage_service: string | null;
}

interface FormValues {
  photos: string[];
  title: string;
  price: string;
  was: string;
  now: string;
  category: string;
  subcategoryId: string;
  newCategory: string;
  description: string;
  itemType: "physical" | "digital";
  condition: string;
  size: string;
  quantity: string;
  oneOfOne: boolean;
  postage: string;
  postageService: string;
  sizeOptions: string;
  colourOptions: string;
  acceptOffers: boolean;
  pinned: boolean;
}

const NEW_CATEGORY = "__new__";

const EMPTY: FormValues = {
  photos: [],
  title: "",
  price: "",
  was: "",
  now: "",
  category: "",
  subcategoryId: "",
  newCategory: "",
  description: "",
  itemType: "physical",
  condition: "Very good",
  size: "",
  quantity: "1",
  oneOfOne: true,
  postage: "",
  postageService: "",
  sizeOptions: "",
  colourOptions: "",
  acceptOffers: true,
  pinned: false,
};

function fromSaved(item: StallSavedItem): FormValues {
  const price = Number(item.price);
  const old = Number(item.compare_at_price) || 0;
  const onSale = old > price;
  const pounds = (n: number) => n.toFixed(2);
  return {
    photos: item.image_urls?.length ? item.image_urls : item.image_url ? [item.image_url] : [],
    title: item.name,
    price: pounds(onSale ? old : price),
    was: onSale ? pounds(old) : "",
    now: onSale ? pounds(price) : "",
    category: item.category ?? "",
    subcategoryId: "",
    newCategory: "",
    description: item.description ?? "",
    itemType: item.item_type === "digital" ? "digital" : "physical",
    condition: item.condition ?? "Very good",
    size: item.size_label ?? "",
    quantity: String(item.stock),
    oneOfOne: item.one_of_one === true,
    postage: pounds(Number(item.postage_price) || 0),
    postageService: item.postage_service ?? "",
    sizeOptions: (item.sizes ?? []).join(", "),
    colourOptions: (item.colors ?? []).join(", "),
    acceptOffers: item.accept_offers !== false,
    pinned: item.pinned === true,
  };
}

/** Reads "£1,200.50", "$12" or "12,50" (how some phone keyboards type a decimal). */
function readPounds(raw: string): number {
  const clean = raw.replace(/[£$€\s]/g, "").replace(/,(\d{1,2})$/, ".$1").replace(/,/g, "");
  const n = Number(clean);
  return clean && Number.isFinite(n) && n > 0 ? n : 0;
}

const moneyOrNull = (raw: string) => (raw.trim() ? readPounds(raw) || raw.trim() : null);
const splitOptions = (raw: string) => raw.split(",").map((s) => s.trim()).filter(Boolean);

export function StallAddItemForm({
  storeId,
  stallName,
  planName,
  unlimitedItems = false,
  buyerProtection = true,
  existingItemCount,
  existingPinnedCount,
  categories,
  categoryRows,
  item,
  currency = "GBP",
}: {
  storeId: string;
  stallName: string;
  planName: string | null;
  /** An admin lifted the item cap for this stall. */
  unlimitedItems?: boolean;
  /** Admin switch for this stall. false: no fee in the buyer preview. */
  buyerProtection?: boolean;
  existingItemCount: number;
  existingPinnedCount: number;
  categories: string[];
  /** Full category rows including `parent_id` so owners can pick main > subcategory. */
  categoryRows?: StallCategoryRow[];
  item?: StallSavedItem;
  /** The currency buyers pay in, from the stall's seller country. */
  currency?: StallCurrency;
}) {
  const router = useRouter();
  const limits = getStallPlanLimits(planName);
  const categoryTree = buildStallCategoryTree(categoryRows ?? []);
  const initialSplit = item ? splitCategorySelection(item.category_id, item.category, categoryTree) : { mainId: "", subId: "" };
  const initialMainName = initialSplit.mainId ? categoryTree.find((n) => n.id === initialSplit.mainId)?.name ?? "" : "";
  const { value: form, setValue, update, restored, discard, markSaved } = useDraft<FormValues>(
    `item:${storeId}:${item?.id ?? "new"}`,
    item
      ? {
          ...fromSaved(item),
          ...(initialMainName ? { category: initialMainName, subcategoryId: initialSplit.subId } : {}),
        }
      : EMPTY
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState<"active" | "draft" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const digital = form.itemType === "digital";
  const sellingPrice = (limits.allowSalePrice && readPounds(form.now)) || readPounds(form.price);
  const postage = digital ? 0 : readPounds(form.postage);
  const totals = calculateSingleItemTotals(sellingPrice, postage, currency, buyerProtection);
  const receives = poundsToPence(sellingPrice) + poundsToPence(postage);
  const atLimit = !item && !unlimitedItems && existingItemCount >= limits.maxItems;
  const pinsUsed = existingPinnedCount - (item?.pinned ? 1 : 0);
  const pinsFull = pinsUsed >= limits.maxPinnedItems;
  const addingCategory = form.category === NEW_CATEGORY;
  const selectedMainNode = categoryTree.find((n) => n.name === form.category || n.id === form.category) ?? null;
  const selectedSubNode =
    selectedMainNode && form.subcategoryId
      ? selectedMainNode.children.find((c) => c.id === form.subcategoryId) ?? null
      : null;
  const isLive = item?.status === "active";
  const isSold = Boolean(item && item.stock <= 0);

  async function save(status: "active" | "draft") {
    setSaving(status);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/stall-items`, {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item?.id,
          title: form.title,
          price: moneyOrNull(form.price),
          compareAtPrice: limits.allowSalePrice ? moneyOrNull(form.was) : null,
          salePrice: limits.allowSalePrice ? moneyOrNull(form.now) : null,
          category: addingCategory ? form.newCategory : selectedSubNode?.name ?? selectedMainNode?.name ?? form.category,
          categoryId: addingCategory ? null : selectedSubNode?.id ?? selectedMainNode?.id ?? null,
          description: form.description,
          photos: form.photos,
          itemType: form.itemType,
          condition: form.condition,
          size: form.size,
          quantity: form.oneOfOne ? (isSold ? 0 : 1) : Number(form.quantity),
          oneOfOne: form.oneOfOne,
          postagePrice: moneyOrNull(form.postage),
          postageService: form.postageService,
          sizeOptions: limits.allowOptions ? splitOptions(form.sizeOptions) : [],
          colourOptions: limits.allowOptions ? splitOptions(form.colourOptions) : [],
          acceptOffers: form.acceptOffers,
          pinned: limits.maxPinnedItems > 0 && form.pinned,
          status,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: json.error || "We could not save this item. Please try again." });
        setSaving(null);
        return;
      }
      markSaved(item ? form : EMPTY);
      router.push(`/dashboard/stall/items?saved=${status === "draft" ? "draft" : item && isLive ? "changes" : "published"}`);
    } catch {
      setMessage({
        ok: false,
        text: "We could not reach the server. What you typed is kept on this device, so you can try again.",
      });
      setSaving(null);
    }
  }

  const lockedSale = !limits.allowSalePrice;
  const lockedOptions = !limits.allowOptions;
  const lockedPins = limits.maxPinnedItems <= 0;
  const pinState = getPinActionState({
    pinned: form.pinned,
    maxPinnedItems: limits.maxPinnedItems,
    pinnedCount: pinsUsed,
  });
  const cannotSave = saving !== null || uploading || atLimit;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save(digital ? "draft" : "active");
      }}
    >
      <StallPageHead
        title={item ? "Edit item" : "Add item"}
        badge={`${stallName} · ${limits.shortLabel}`}
        back={{ href: "/dashboard/stall/items", label: "Items" }}
      />
      {restored ? (
        <div className="pc-sd-lock-note is-top" role="status">
          <span>We kept what you were typing last time.</span>
          <button type="button" className="pc-sd-btn is-text" onClick={discard}>
            Start again
          </button>
        </div>
      ) : null}

      <div className="pc-sd-columns">
        <div className="pc-sd-column">
          <StallPhotos
            storeId={storeId}
            photos={form.photos}
            max={limits.maxPhotosPerItem}
            onChange={(change) => setValue((prev) => ({ ...prev, photos: change(prev.photos) }))}
            onBusy={setUploading}
          />

          <section className="pc-sd-card">
            <h2>Item details</h2>
            <div className="pc-sd-group">
              <label className="pc-sd-field">
                <span>Title</span>
                <input
                  type="text"
                  maxLength={140}
                  enterKeyHint="next"
                  value={form.title}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <label className="pc-sd-field">
                <span>Price</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => update({ price: e.target.value })}
                  placeholder={`${currencySymbol(currency)}0.00`}
                />
              </label>
              <label className="pc-sd-field">
                <span>Category</span>
                <select
                  value={form.category}
                  onChange={(e) => update({ category: e.target.value, subcategoryId: "" })}
                >
                  <option value="">No category</option>
                  {categoryTree.length > 0
                    ? categoryTree.map((node) => (
                        <option key={node.id} value={node.name}>
                          {node.name}
                        </option>
                      ))
                    : [...new Set([...categories, ...(item?.category ? [item.category] : [])])].map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                  <option value={NEW_CATEGORY}>+ New category</option>
                </select>
              </label>
              {selectedMainNode && selectedMainNode.children.length > 0 ? (
                <label className="pc-sd-field">
                  <span>Subcategory (optional)</span>
                  <select
                    value={form.subcategoryId}
                    onChange={(e) => update({ subcategoryId: e.target.value })}
                  >
                    <option value="">All {selectedMainNode.name}</option>
                    {selectedMainNode.children.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {addingCategory ? (
                <label className="pc-sd-field">
                  <span>New category name</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.newCategory}
                    onChange={(e) => update({ newCategory: e.target.value })}
                  />
                  <small className="pc-sd-hint">It becomes a tab on your stall when you save this item.</small>
                </label>
              ) : null}
              <label className="pc-sd-field">
                <span>Description</span>
                <textarea
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) => update({ description: e.target.value })}
                  placeholder="Condition, fit, measurements"
                />
              </label>
            </div>

            <section className={`pc-sd-feature-group${lockedSale ? " is-locked" : ""}`}>
              <header className="pc-sd-feature-head">
                <h3>Sale price</h3>
                {lockedSale ? <PlanBadge plan="Plus" /> : null}
              </header>
              <div className="pc-sd-field-pair">
                {(["was", "now"] as const).map((key) => (
                  <label key={key} className="pc-sd-field">
                    <span>{key === "was" ? "Was" : "Now"}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={lockedSale}
                      value={form[key]}
                      onChange={(e) => update({ [key]: e.target.value })}
                      placeholder={`${currencySymbol(currency)}0.00`}
                    />
                  </label>
                ))}
              </div>
              {lockedSale ? <UpgradeLink plan="Plus" /> : null}
            </section>
          </section>

          <section className="pc-sd-card">
            <h2>Item type</h2>
            <div className="pc-sd-group">
              <label className={`pc-sd-option${digital ? "" : " is-selected"}`}>
                <span>Physical</span>
                <input
                  type="radio"
                  name="stall-item-type"
                  checked={!digital}
                  onChange={() => update({ itemType: "physical" })}
                />
              </label>
              <label
                className={`pc-sd-option${
                  !limits.allowDigitalDownloads ? " is-locked" : digital ? " is-selected" : ""
                }`}
              >
                <span>Digital download</span>
                <span className="pc-sd-option-end">
                  {limits.allowDigitalDownloads ? null : <PlanBadge plan="Pro" />}
                  <input
                    type="radio"
                    name="stall-item-type"
                    disabled={!limits.allowDigitalDownloads}
                    checked={digital}
                    onChange={() => update({ itemType: "digital" })}
                  />
                </span>
              </label>
              {limits.allowDigitalDownloads ? null : <UpgradeLink plan="Pro" />}
              {digital ? <p className="pc-sd-lock-note">{DIGITAL_NOT_READY}</p> : null}
            </div>
          </section>

          {digital ? null : (
            <section className="pc-sd-card">
              <h2>Physical item</h2>
              <div className="pc-sd-field-pair">
                <label className="pc-sd-field">
                  <span>Condition</span>
                  <select value={form.condition} onChange={(e) => update({ condition: e.target.value })}>
                    {STALL_ITEM_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pc-sd-field">
                  <span>Size</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.size}
                    onChange={(e) => update({ size: e.target.value })}
                  />
                </label>
                <label className="pc-sd-field">
                  <span>Quantity</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={form.oneOfOne}
                    value={form.oneOfOne ? "1" : form.quantity}
                    onChange={(e) => update({ quantity: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                  />
                </label>
              </div>
              <label className="pc-sd-toggle">
                <span>
                  One of one
                  {form.oneOfOne ? <small>Quantity is locked at 1.</small> : null}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form.oneOfOne}
                  onChange={(e) =>
                    update(e.target.checked ? { oneOfOne: true, quantity: "1" } : { oneOfOne: false })
                  }
                />
              </label>
              <div className="pc-sd-field-pair">
                <label className="pc-sd-field">
                  <span>Postage price</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.postage}
                    onChange={(e) => update({ postage: e.target.value })}
                    placeholder={`${currencySymbol(currency)}0.00`}
                  />
                </label>
              </div>
              <label className="pc-sd-field">
                <span>Postage service</span>
                <input
                  type="text"
                  maxLength={80}
                  value={form.postageService}
                  onChange={(e) => update({ postageService: e.target.value })}
                  placeholder="Such as Royal Mail Tracked 48"
                />
              </label>

              <section className={`pc-sd-feature-group${lockedOptions ? " is-locked" : ""}`}>
                <header className="pc-sd-feature-head">
                  <h3>Size and colour options</h3>
                  {lockedOptions ? <PlanBadge plan="Plus" /> : null}
                </header>
                <div className="pc-sd-field-pair">
                  <label className="pc-sd-field">
                    <span>Size options</span>
                    <input
                      type="text"
                      disabled={lockedOptions}
                      value={form.sizeOptions}
                      onChange={(e) => update({ sizeOptions: e.target.value })}
                      placeholder="S, M, L"
                    />
                  </label>
                  <label className="pc-sd-field">
                    <span>Colour options</span>
                    <input
                      type="text"
                      disabled={lockedOptions}
                      value={form.colourOptions}
                      onChange={(e) => update({ colourOptions: e.target.value })}
                      placeholder="Blue, Cream"
                    />
                  </label>
                </div>
                {lockedOptions ? <UpgradeLink plan="Plus" /> : <p className="pc-sd-hint">Put a comma between each one.</p>}
              </section>
            </section>
          )}
        </div>

        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Listing options</h2>
            <label className="pc-sd-toggle">
              <span>
                Accept offers
                <small>Buyers can suggest a price. You accept, decline or counter.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={form.acceptOffers}
                onChange={(e) => update({ acceptOffers: e.target.checked })}
              />
            </label>
            <section className={`pc-sd-feature-group${lockedPins ? " is-locked" : ""}`}>
              <header className="pc-sd-feature-head">
                <h3>Pin to top of stall</h3>
                {lockedPins ? <PlanBadge plan="Plus" /> : null}
              </header>
              <label className="pc-sd-toggle">
                <span>
                  {lockedPins ? "Pinning is locked" : `Up to ${limits.maxPinnedItems} pinned items`}
                  {lockedPins ? null : (
                    <small>
                      {pinState.kind === "full" ? pinState.note : `${pinsUsed} used by other items`}
                    </small>
                  )}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  disabled={lockedPins || (pinsFull && !form.pinned)}
                  checked={!lockedPins && form.pinned}
                  onChange={(e) => update({ pinned: e.target.checked })}
                />
              </label>
              {lockedPins ? <UpgradeLink plan="Plus" /> : null}
            </section>
          </section>

          <section className="pc-sd-card">
            <h2>Buyer preview</h2>
            {sellingPrice > 0 ? (
              <div className="pc-sd-price-preview">
                <p>
                  Buyers see <strong>{formatStallMoney(totals.totalPence, currency)}</strong> {buyerProtection ? "incl. postage and Buyer Protection" : "incl. postage"}. You
                  receive <strong>{formatStallMoney(receives, currency)}</strong>
                  {postage > 0 ? " incl. postage" : ""} (0% seller fee).
                </p>
                <p>
                  On your stall: <strong>{stallHeadlinePrice(sellingPrice, currency, buyerProtection).formattedAllIn}</strong>
                  {buyerProtection ? " incl. Buyer Protection" : ""}, {stallPostageLabel(postage, digital, currency).toLowerCase()}.
                </p>
              </div>
            ) : (
              <p className="pc-sd-hint">Enter a price to see what buyers pay and what you receive.</p>
            )}
          </section>

          <section className="pc-sd-card">
            <h2>Item limit</h2>
            <StallItemMeter planName={planName} count={existingItemCount} unlimited={unlimitedItems} />
          </section>

          <div className="pc-sd-savebar" data-save-bar>
            {atLimit ? (
              <p className="pc-sd-message is-error" role="alert">
                Your stall is full ({limits.maxItems} items). Delete an item or move up a plan to add more.
              </p>
            ) : (
              <StallMessage message={message} />
            )}
            <div className="pc-sd-actions">
              <button type="submit" className="pc-sd-btn is-primary" disabled={cannotSave || digital}>
                {saving === "active" ? "Saving..." : isLive ? "Save changes" : "Publish"}
              </button>
              <button
                type="button"
                className="pc-sd-btn is-secondary"
                disabled={cannotSave}
                onClick={() => void save("draft")}
              >
                {saving === "draft" ? "Saving..." : isLive ? "Move to drafts" : "Save draft"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
