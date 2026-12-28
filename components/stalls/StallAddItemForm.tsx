"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { StallPhotos } from "@/components/stalls/StallPhotos";
import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { StallPresetPicker } from "@/components/stalls/StallPresetPicker";
import { StallVariantEditor } from "@/components/stalls/StallVariantEditor";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { PlanBadge, StallMessage, StallPageHead, UpgradeLink } from "@/components/stalls/StallDashboardShell";
import { useDraft } from "@/components/stalls/useDraft";
import { DIGITAL_NOT_READY } from "@/lib/stalls/itemInput";
import {
  EMPTY_ITEM_FORM,
  NEW_CATEGORY,
  PRESET_CATEGORY,
  readPounds,
  readStallItemForm,
  stallConditionChoices,
  stallItemFormFromSaved,
  stallItemPayload,
  type StallItemFormValues,
  type StallSavedItem,
} from "@/lib/stalls/itemForm";
import {
  buildStallCategoryTree,
  splitCategorySelection,
  type StallCategoryRow,
} from "@/lib/stalls/categories";
import {
  matchPresetCategory,
  readStallItemFacts,
  readStallPreset,
  STALL_PRESET_CONFIG,
  type StallItemFact,
  type StallItemPreset,
} from "@/lib/stalls/itemPresets";
import {
  stallVariantsFromItem,
  stallVariantsPayload,
  stallVariantsProblem,
  totalStallStock,
} from "@/lib/stalls/variantForm";
import { getPinActionState, itemLimitsFor, type StallItemRoom } from "@/lib/stalls/plans";
import { currencySymbol, formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import {
  calculateSingleItemTotals,
  poundsToPence,
  stallHeadlinePrice,
  stallPostageLabel,
} from "@/lib/stalls/pricing";
import { useStallSay } from "@/components/stalls/useActiveStall";

export type { StallSavedItem };

/** The dropdown needs a value for "nothing chosen". */
const NONE = "__none";

const NO_CHOICE = "__none__";

export function StallAddItemForm({
  storeId,
  stallName,
  planName,
  unlimitedItems = false,
  itemRoom,
  buyerProtection = true,
  existingItemCount,
  existingPinnedCount,
  categories,
  categoryRows,
  item,
  currency = "GBP",
  lastPreset,
}: {
  storeId: string;
  stallName: string;
  planName: string | null;
  /** An admin lifted the item cap for this stall. */
  unlimitedItems?: boolean;
  /** A co-owner of a store that was a stall: the Store plan's item room. */
  itemRoom?: StallItemRoom;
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
  /** What the newest item on this stall was, so the next one opens the same way. */
  lastPreset?: StallItemPreset;
}) {
  const say = useStallSay();
  const router = useRouter();
  const limits = itemLimitsFor(planName, itemRoom);
  const categoryTree = buildStallCategoryTree(categoryRows ?? []);
  const blank: StallItemFormValues = lastPreset ? { ...EMPTY_ITEM_FORM, preset: lastPreset } : EMPTY_ITEM_FORM;
  const { value: form, setValue, update, restored, discard, markSaved } = useDraft<StallItemFormValues>(
    `item:${storeId}:${item?.id ?? "new"}`,
    item
      ? stallItemFormFromSaved(item, categoryTree)
      : blank
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState<"active" | "draft" | null>(null);
  const [askSingle, setAskSingle] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const digital = form.itemType === "digital";
  const preset = STALL_PRESET_CONFIG[form.preset];
  const {
    saved,
    untouchedOldLists,
    multi,
    stockPerOption,
    factLabels,
    sizeBelow,
    canCreatePreset,
    addingCategory,
    creatingPreset,
    selectedMainNode,
  } = readStallItemForm(form, { item, limits, categoryTree, categories });
  const lockedWithVariants = !limits.allowOptions && saved.state.rows.some((row) => row.id);
  // With options on, colour and size are chosen in the options. What was typed before stays, as a line with Clear.
  const askedBelow = new Set(multi ? preset.axes.map((a) => a.name.toLowerCase()) : []);
  const factFields = factLabels.filter((label) => !askedBelow.has(label.toLowerCase()));
  const keptValues = !multi
    ? []
    : [
        ...factLabels.filter((label) => !factFields.includes(label) && form.facts[label]?.trim()).map((label) => ({ label, value: form.facts[label] })),
        ...(form.size.trim() && !sizeBelow ? [{ label: preset.sizeLabel, value: form.size }] : []),
      ];
  const sellingPrice = (limits.allowSalePrice && readPounds(form.now)) || readPounds(form.price);
  const freePostage = limits.freePostageRules && form.freePostage;
  const postage = digital || freePostage ? 0 : readPounds(form.postage);
  const totals = calculateSingleItemTotals(sellingPrice, postage, currency, buyerProtection);
  const receives = poundsToPence(sellingPrice) + poundsToPence(postage);
  const atLimit = !item && !unlimitedItems && existingItemCount >= limits.maxItems;
  const pinsUsed = existingPinnedCount - (item?.pinned ? 1 : 0);
  const pinsFull = pinsUsed >= limits.maxPinnedItems;
  const savedCategoryMissing =
    categoryTree.length > 0 &&
    form.category !== "" &&
    form.category !== NEW_CATEGORY &&
    form.category !== PRESET_CATEGORY &&
    !categoryTree.some((n) => n.name === form.category || n.id === form.category);
  const isLive = item?.status === "active";

  function choosePreset(next: StallItemPreset) {
    setValue((prev) => ({
      ...prev,
      preset: next,
      // "Create Shoes" follows the tile; Custom has no category to create.
      ...(prev.category === PRESET_CATEGORY &&
      (next === "custom" || matchPresetCategory(next, categoryTree.length > 0 ? categoryTree : categories.map((name) => ({ name }))))
        ? { category: "" }
        : {}),
    }));
  }

  function chooseMulti(on: boolean) {
    if (on) return update({ multi: true });
    if (form.variants.groups.some((g) => g.values.length > 0)) return setAskSingle(true);
    update({ multi: false });
  }

  function sellAsOne() {
    const total = totalStallStock(form.variants);
    update({ multi: false, ...(untouchedOldLists ? {} : { quantity: String(total), oneOfOne: form.oneOfOne && total === 1 }) });
  }

  async function save(status: "active" | "draft") {
    const problem =
      digital || !stockPerOption
        ? null
        : stallVariantsProblem(form.variants) ??
          (form.variants.rows.length === 0 ? `Add the choices buyers can pick, or switch off "${preset.multiLabel}".` : null);
    if (problem) return setMessage({ ok: false, text: problem });
    setSaving(status);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/stall-items`, {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stallItemPayload(form, status, { item, limits, categoryTree, categories })),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: json.error || "We could not save this item. Please try again." });
        setSaving(null);
        return;
      }
      markSaved(item ? form : { ...EMPTY_ITEM_FORM, preset: form.preset });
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
        badge={`${stallName} · ${itemRoom ? "Store" : limits.shortLabel}`}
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
          <section className="pc-sd-card">
            <h2>What are you selling?</h2>
            <StallPresetPicker value={form.preset} onChange={choosePreset} />
            <div className="pc-sd-group">
              <div className="pc-sd-field">
                <label htmlFor="stall-item-category">Category</label>
                <StallFieldSelect
                  id="stall-item-category"
                  value={form.category === PRESET_CATEGORY && !canCreatePreset ? NO_CHOICE : form.category || NO_CHOICE}
                  onValueChange={(value) => update({ category: value === NO_CHOICE ? "" : value, subcategoryId: "" })}
                  options={[
                    { value: NO_CHOICE, label: "No category" },
                    ...(canCreatePreset ? [{ value: PRESET_CATEGORY, label: `Create ${preset.category}` }] : []),
                    ...(categoryTree.length > 0
                      ? [
                          ...categoryTree.map((node) => ({ value: node.name, label: node.name })),
                          // A saved category that no longer exists still shows, so the owner sees what is set.
                          ...(savedCategoryMissing ? [{ value: form.category, label: form.category }] : []),
                        ]
                      : [...new Set([...categories, ...(item?.category ? [item.category] : [])])].map((name) => ({ value: name, label: name }))),
                    { value: NEW_CATEGORY, label: "+ New category" },
                  ]}
                />
              </div>
              {creatingPreset ? (
                <p className="pc-sd-hint">{preset.category} {say("becomes a tab on your stall when you save this item.")}</p>
              ) : null}
              {selectedMainNode && selectedMainNode.children.length > 0 ? (
                <div className="pc-sd-field">
                  <label htmlFor="stall-item-subcategory">Subcategory (optional)</label>
                  <StallFieldSelect
                    id="stall-item-subcategory"
                    value={form.subcategoryId || NO_CHOICE}
                    onValueChange={(value) => update({ subcategoryId: value === NO_CHOICE ? "" : value })}
                    options={[
                      { value: NO_CHOICE, label: `All ${selectedMainNode.name}` },
                      ...selectedMainNode.children.map((sub) => ({ value: sub.id, label: sub.name })),
                    ]}
                  />
                </div>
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
                  <small className="pc-sd-hint">{say("It becomes a tab on your stall when you save this item.")}</small>
                </label>
              ) : null}
            </div>
          </section>

          <StallPhotos
            storeId={storeId}
            photos={form.photos}
            max={limits.maxPhotosPerItem}
            onChange={(change) => setValue((prev) => ({ ...prev, photos: change(prev.photos) }))}
            onBusy={setUploading}
          />

          <section className="pc-sd-card">
            <h2>Title and price</h2>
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
            </div>
          </section>

          {digital ? null : (
            <section className="pc-sd-card">
              <h2>Details and stock</h2>
              <div className="pc-sd-field-pair">
                <div className="pc-sd-field">
                  <label htmlFor="stall-item-condition">Condition</label>
                  <StallFieldSelect
                    id="stall-item-condition"
                    value={form.condition || NO_CHOICE}
                    placeholder="Choose"
                    onValueChange={(value) => update({ condition: value === NO_CHOICE ? "" : value })}
                    options={[{ value: NO_CHOICE, label: "Choose" }, ...stallConditionChoices(item?.condition).map((c) => ({ value: c, label: c }))]} 
                  />
                </div>
                {factFields.map((label) => (
                  <label key={label} className="pc-sd-field">
                    <span>{label}</span>
                    <input
                      type="text"
                      maxLength={80}
                      value={form.facts[label] ?? ""}
                      onChange={(e) => {
                        const next = e.target.value;
                        setValue((prev) => ({ ...prev, facts: { ...prev.facts, [label]: next } }));
                      }}
                    />
                  </label>
                ))}
                {multi ? null : (
                  <label className="pc-sd-field">
                    <span>{preset.sizeLabel}</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={form.size}
                      onChange={(e) => update({ size: e.target.value })}
                    />
                  </label>
                )}
                {stockPerOption || lockedWithVariants ? null : (
                  <label className="pc-sd-field">
                    <span>Stock</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.quantity}
                      onChange={(e) => {
                        const quantity = e.target.value.replace(/\D/g, "").slice(0, 4);
                        update({ quantity, ...(Number(quantity) > 1 ? { oneOfOne: false } : {}) });
                      }}
                    />
                  </label>
                )}
              </div>
              {keptValues.map(({ label, value }) => (
                <p key={label} className="pc-sd-hint pc-sd-kept">
                  <span>
                    {label} {value} shows on every choice.
                  </span>
                  <button
                    type="button"
                    className="pc-sd-btn is-text"
                    aria-label={`Clear ${label.toLowerCase()}`}
                    onClick={() =>
                      setValue((prev) =>
                        label === preset.sizeLabel ? { ...prev, size: "" } : { ...prev, facts: { ...prev.facts, [label]: "" } }
                      )
                    }
                  >
                    Clear
                  </button>
                </p>
              ))}

              <section className={`pc-sd-feature-group is-switch${lockedOptions ? " is-locked" : ""}`}>
                {lockedOptions ? (
                  <header className="pc-sd-feature-head">
                    <h3>{preset.multiLabel}</h3>
                    <PlanBadge plan="Plus" />
                  </header>
                ) : (
                  <label className="pc-sd-toggle">
                    <span>
                      {preset.multiLabel}
                      <small>
                        {untouchedOldLists
                          ? "These have no stock of their own yet. Fill in the stock below to track each one."
                          : "Each one gets its own price, stock and photos."}
                      </small>
                    </span>
                    <input type="checkbox" role="switch" checked={form.multi} onChange={(e) => chooseMulti(e.target.checked)} />
                  </label>
                )}
                {lockedOptions ? (
                  <>
                    <p className="pc-sd-hint">
                      {lockedWithVariants
                        ? `The options you saved stay on this item.${itemRoom ? "" : " Changing them needs Plus."}`
                        : "Sell one item in several colours or sizes, each with its own price, stock and photos."}
                    </p>
                    <UpgradeLink plan="Plus" />
                  </>
                ) : multi ? (
                    <StallVariantEditor
                      value={form.variants}
                      axes={preset.axes}
                      photos={form.photos}
                      itemPriceLabel={sellingPrice > 0 ? sellingPrice.toFixed(2) : "0.00"}
                      currencyMark={currencySymbol(currency)}
                      onChange={(variants) => update({ variants })}
                    />
                ) : null}
              </section>
            </section>
          )}

          {digital ? null : (
            <section className="pc-sd-card">
              <h2>Postage</h2>
              <label className="pc-sd-toggle">
                <span>
                  Free postage on this item
                  {limits.freePostageRules ? <small>Buyers pay nothing for Standard postage. Express keeps its price.</small> : null}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  disabled={!limits.freePostageRules}
                  checked={form.freePostage}
                  aria-describedby={limits.freePostageRules || itemRoom ? undefined : "item-free-postage-lock"}
                  onChange={(e) => update({ freePostage: e.target.checked })}
                />
              </label>
              {limits.freePostageRules || itemRoom ? null : (
                <p id="item-free-postage-lock" className="pc-sd-lock-note">
                  <span>
                    <Link href="/dashboard/stall/plan">Free postage offers come with Plus and Pro</Link>
                    {form.freePostage ? ". Your saved choice comes back when you upgrade." : null}
                  </span>
                </p>
              )}
              <div className="pc-sd-field-pair">
                {freePostage ? null : (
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
                )}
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

              </div>
            </section>
          )}

          <section className="pc-sd-card">
            <h2>Description</h2>
            <div className={digital ? "pc-sd-group" : "pc-sd-field-pair"}>
              <label className="pc-sd-field">
                <span>Tell buyers more (optional)</span>
                <textarea
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) => update({ description: e.target.value })}
                  placeholder="Condition, fit, measurements"
                />
              </label>
              {digital ? null : (
                <label className="pc-sd-field">
                  <span>Fabric &amp; care (optional)</span>
                  <textarea
                    maxLength={2000}
                    value={form.careNotes}
                    onChange={(e) => update({ careNotes: e.target.value })}
                    placeholder="Fabric mix, washing and care notes"
                  />
                </label>
              )}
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
        </div>

        <div className="pc-sd-column has-savebar">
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
                  {say("On your stall:")} <strong>{stallHeadlinePrice(sellingPrice, currency, buyerProtection).formattedAllIn}</strong>
                  {buyerProtection ? " incl. Buyer Protection" : ""}, {stallPostageLabel(postage, digital, currency).toLowerCase()}.
                </p>
                {stockPerOption && form.variants.rows.some((row) => row.price != null) ? (
                  <p>Options with their own price show that price instead.</p>
                ) : null}
              </div>
            ) : (
              <p className="pc-sd-hint">Enter a price to see what buyers pay and what you receive.</p>
            )}
          </section>

          {/* A store that was a stall without downloads has nothing to choose between. */}
          {itemRoom && !limits.allowDigitalDownloads && !digital ? null : (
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
          )}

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
            {digital || stockPerOption || lockedWithVariants ? null : (
              <label className="pc-sd-toggle">
                <span>
                  One of one
                  <small>Marks it as the only one. Stock is set to 1.</small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form.oneOfOne}
                  onChange={(e) =>
                    update(e.target.checked ? { oneOfOne: true, ...(Number(form.quantity) > 1 ? { quantity: "1" } : {}) } : { oneOfOne: false })
                  }
                />
              </label>
            )}
            <section className={`pc-sd-feature-group${lockedPins ? " is-locked" : ""}`}>
              <header className="pc-sd-feature-head">
                <h3>{say("Pin to top of stall")}</h3>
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
            <h2>Item limit</h2>
            <StallItemMeter planName={planName} count={existingItemCount} unlimited={unlimitedItems} room={itemRoom} />
          </section>

          <div className="pc-sd-savebar" data-save-bar>
            {atLimit ? (
              <p className="pc-sd-message is-error" role="alert">
                {say("Your stall is full")} ({limits.maxItems} items). Delete an item or{" "}
                {itemRoom ? "ask the store owner to move up a Store plan" : "move up a plan"} to add more.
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
      <StallConfirm
        open={askSingle}
        title="Sell this as one item?"
        body={`Buyers will no longer pick from your ${
          form.variants.rows.length === 1 ? "1 choice" : `${form.variants.rows.length} choices`
        }. Switch it back on before you save and everything you filled in is still here. After you save, the choices are removed.`}
        confirmLabel="Sell as one item"
        onConfirm={sellAsOne}
        onClose={() => setAskSingle(false)}
      />
    </form>
  );
}
