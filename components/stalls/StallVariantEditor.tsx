"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { StallConfirm } from "@/components/stalls/StallSheet";
import {
  droppedRowsWithData,
  newGroupKey,
  renameGroup,
  type VariantGridRow,
  type VariantGroup,
  type VariantsState,
} from "@/components/dashboard/products/variantsData";
import { variantKey } from "@/lib/commerce/variantMatrix";
import { MAX_VARIANT_OPTIONS } from "@/lib/stalls/itemInput";
import type { StallPresetAxis } from "@/lib/stalls/itemPresets";
import { photoOption, planStallVariants, rowPhotos, stallVariantLabel, totalStallStock, withPhotos } from "@/lib/stalls/variantForm";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A price box that keeps what is typed ("24.") and passes on the number. */
function PriceInput({
  value,
  placeholder,
  label,
  onChange,
}: {
  value: number | null | undefined;
  placeholder: string;
  label: string;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === null || value === undefined ? "" : Number.isInteger(value) ? String(value) : value.toFixed(2));
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={shown}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,]/g, "").slice(0, 9);
        setText(raw);
        const n = Number(raw.replace(",", "."));
        onChange(raw.trim() === "" || !Number.isFinite(n) ? null : Math.round(n * 100) / 100);
      }}
      onBlur={() => setText(null)}
    />
  );
}

function StockInput({
  value,
  label,
  placeholder,
  onChange,
}: {
  value: number | null | undefined;
  label: string;
  placeholder: string;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={value === null || value === undefined ? "" : String(value)}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
        onChange(digits === "" ? undefined : Number(digits));
      }}
    />
  );
}

/** One option: its name, the choices, one-tap choices and a box to type more. */
function OptionBlock({
  name,
  group,
  axis,
  onRename,
  onAdd,
  onRemoveValue,
  onRemove,
}: {
  name: string;
  group: VariantGroup | null;
  axis: StallPresetAxis | null;
  onRename: (name: string) => boolean;
  onAdd: (values: string[]) => void;
  onRemoveValue: (value: string) => void;
  onRemove: (() => void) | null;
}) {
  const [typed, setTyped] = useState("");
  const [typedName, setTypedName] = useState<string | null>(null);
  const [clash, setClash] = useState(false);
  const values = group?.values.map((v) => v.value) ?? [];
  const has = (value: string) => values.some((v) => same(v, value));
  const quick = new Set((axis?.sets ?? []).flatMap((s) => s.values.map((v) => v.toLowerCase())));
  // One-tap choices show as pressed below, so only the seller's own words need a tag here.
  const own = values.filter((v) => !quick.has(v.toLowerCase()));
  const noun = name.trim().toLowerCase() || "choice";

  function addTyped() {
    const list = typed.split(",").map((v) => v.trim().slice(0, 40)).filter(Boolean);
    if (list.length > 0) onAdd(list);
    setTyped("");
  }

  return (
    <div className="pc-sd-variant-option">
      <div className="pc-sd-variant-option-head">
        {group && !axis ? (
          <label className="pc-sd-field">
            <span>Option name</span>
            <input
              type="text"
              maxLength={40}
              value={typedName ?? group.name}
              placeholder="Such as Material"
              onChange={(e) => {
                setClash(false);
                setTypedName(e.target.value);
              }}
              onBlur={() => {
                if (typedName !== null && typedName.trim() !== group.name) setClash(!onRename(typedName.trim()));
                setTypedName(null);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                e.currentTarget.blur();
              }}
            />
          </label>
        ) : (
          <h4>{name}</h4>
        )}
        {onRemove ? (
          <button type="button" className="pc-sd-btn is-text" aria-label={`${axis ? "Clear" : "Remove"} ${name.trim() || "this option"}`} onClick={onRemove}>
            {axis ? "Clear" : "Remove"}
          </button>
        ) : null}
      </div>
      {clash ? <p className="pc-sd-hint is-error">Another option already has that name.</p> : null}

      {(axis?.sets ?? []).map((set) => {
        const all = set.values.every(has);
        return (
          <div key={set.label} className="pc-sd-variant-quick">
            {/^colours$/i.test(set.label) ? null : (
              <div className="pc-sd-variant-quick-head">
                <span>{set.label}</span>
                {all ? null : (
                  <button type="button" className="pc-sd-btn is-text" onClick={() => onAdd(set.values)}>
                    Add all
                  </button>
                )}
              </div>
            )}
            <div className="pc-sd-variant-chips">
              {set.values.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="pc-sd-variant-chip"
                  aria-pressed={has(value)}
                  onClick={() => (has(value) ? onRemoveValue(value) : onAdd([value]))}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {own.length > 0 ? (
        <ul className="pc-sd-variant-chips" aria-label={`Your ${noun} choices`}>
          {own.map((value) => (
            <li key={value} className="pc-sd-variant-chip is-own">
              {value}
              <button type="button" aria-label={`Remove ${value}`} onClick={() => onRemoveValue(value)}>
                <X size={14} strokeWidth={1.8} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="pc-sd-variant-add">
        <label className="pc-sd-field">
          <span>{axis ? `Another ${noun}` : `Add a ${noun}`}</span>
          <input
            type="text"
            value={typed}
            maxLength={200}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={addTyped}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              addTyped();
            }}
          />
        </label>
        <button type="button" className="pc-sd-btn is-secondary" disabled={!typed.trim()} onClick={addTyped}>
          Add
        </button>
      </div>
    </div>
  );
}

/** Options and variants of a stall item: a price and a stock for each combination, and photos for each colour. */
export function StallVariantEditor({
  value,
  axes,
  photos,
  itemPriceLabel,
  currencyMark,
  onChange,
}: {
  value: VariantsState;
  axes: StallPresetAxis[];
  photos: string[];
  /** Shown in an empty price box: the item price it falls back to. */
  itemPriceLabel: string;
  currencyMark: string;
  onChange: (next: VariantsState) => void;
}) {
  const [pending, setPending] = useState<{ next: VariantsState; count: number; what: string } | null>(null);
  const [bulkPrice, setBulkPrice] = useState<number | null>(null);
  const [bulkStock, setBulkStock] = useState<number | undefined>(undefined);

  const { groups, rows } = value;
  const groupFor = (axis: StallPresetAxis) => groups.find((g) => same(g.name, axis.name)) ?? null;
  const ownGroups = groups.filter((g) => !axes.some((a) => same(a.name, g.name)));
  const photoGroup = photoOption(groups);
  const ready = groups.filter((g) => g.name.trim() && g.values.length > 0);

  /** Applies new options, asking first when a combination with typed data would go. */
  function apply(nextGroups: VariantGroup[], what = "") {
    const next = planStallVariants(value, nextGroups);
    const lost = next.overLimit ? [] : droppedRowsWithData(value, next);
    if (lost.length > 0) setPending({ next, count: lost.length, what });
    else onChange(next);
  }

  function add(axis: StallPresetAxis | null, group: VariantGroup | null, list: string[]) {
    const base = group?.values ?? [];
    const merged = [...base];
    for (const v of list) if (!merged.some((m) => same(m.value, v))) merged.push({ value: v, attributeValueId: null });
    // One-tap sizes keep their natural order however they were tapped.
    const order = (axis?.sets ?? []).flatMap((s) => s.values);
    if (axis && !/colou?r/i.test(axis.name) && merged.every((m) => order.includes(m.value))) {
      merged.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
    }
    if (group) return apply(groups.map((g) => (g.key === group.key ? { ...g, values: merged } : g)));
    if (!axis) return;
    const created: VariantGroup = { key: newGroupKey(), id: null, name: axis.name, attributeId: null, values: merged };
    const rank = (name: string) => {
      const i = axes.findIndex((a) => same(a.name, name));
      return i < 0 ? axes.length : i;
    };
    const at = groups.findIndex((g) => rank(g.name) > rank(axis.name));
    apply(at < 0 ? [...groups, created] : [...groups.slice(0, at), created, ...groups.slice(at)]);
  }

  function removeValue(group: VariantGroup, choice: string) {
    const left = group.values.filter((v) => !same(v.value, choice));
    // The last choice of a one-tap option takes the option with it.
    const next =
      left.length === 0 && axes.some((a) => same(a.name, group.name))
        ? groups.filter((g) => g.key !== group.key)
        : groups.map((g) => (g.key === group.key ? { ...g, values: left } : g));
    apply(next, choice);
  }

  const setRow = (key: string, patch: Partial<VariantGridRow>) =>
    onChange({ ...value, rows: rows.map((r) => (variantKey(r.options) === key ? { ...r, ...patch } : r)) });

  const block = (name: string, group: VariantGroup | null, axis: StallPresetAxis | null) => (
    <OptionBlock
      key={group?.key ?? `axis-${name}`}
      name={name}
      group={group}
      axis={axis}
      onRename={(next) => {
        if (!group) return false;
        const renamed = renameGroup(value, group.key, next, { price: null });
        if (!renamed) return false;
        onChange(planStallVariants(renamed, renamed.groups));
        return true;
      }}
      onAdd={(list) => add(axis, group, list)}
      onRemoveValue={(choice) => group && removeValue(group, choice)}
      onRemove={group ? () => apply(groups.filter((g) => g.key !== group.key), group.name) : null}
    />
  );

  return (
    <div className="pc-sd-variants">
      {axes.map((axis) => block(axis.name, groupFor(axis), axis))}
      {ownGroups.map((group) => block(group.name, group, null))}
      {groups.length < MAX_VARIANT_OPTIONS ? (
        <button
          type="button"
          className="pc-sd-btn is-secondary"
          onClick={() =>
            onChange({ ...value, groups: [...groups, { key: newGroupKey(), id: null, name: "", attributeId: null, values: [] }] })
          }
        >
          <Plus size={16} strokeWidth={1.8} aria-hidden />
          <span>{axes.length > 0 ? "Add your own option" : "Add an option"}</span>
        </button>
      ) : null}

      {value.overLimit ? (
        <p className="pc-sd-message is-error" role="alert">
          That makes {value.overLimit} combinations. An item can have up to 100, so remove some choices.
        </p>
      ) : null}

      {photoGroup && rows.length > 0 ? (
        <div className="pc-sd-variant-photos">
          <h4>Photos for each {photoGroup.name.trim().toLowerCase()}</h4>
          {photos.length === 0 ? (
            <p className="pc-sd-hint">Add photos above, then choose which ones belong to each {photoGroup.name.trim().toLowerCase()}. This is optional.</p>
          ) : (
            <>
              <p className="pc-sd-hint">Optional. Tap every photo that shows it. Buyers who pick it see only those photos.</p>
              {photoGroup.values.map(({ value: choice }) => {
                const name = photoGroup.name.trim();
                const chosen = rowPhotos(rows.find((r) => r.options[name] === choice));
                const toggle = (src: string) =>
                  photos.filter((p) => (p === src ? !chosen.includes(p) : chosen.includes(p)));
                return (
                  <div key={choice} className="pc-sd-variant-photo-row" role="group" aria-label={`Photos for ${choice}`}>
                    <span>{choice}</span>
                    <div>
                      {photos.map((src, index) => (
                        <button
                          key={src}
                          type="button"
                          aria-pressed={chosen.includes(src)}
                          aria-label={`Photo ${index + 1}`}
                          onClick={() =>
                            onChange({
                              ...value,
                              rows: rows.map((r) => (r.options[name] === choice ? withPhotos(r, toggle(src)) : r)),
                            })
                          }
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- the seller's own upload, any host */}
                          <img src={src} alt="" loading="lazy" />
                          {chosen.includes(src) ? <Check size={14} strokeWidth={2.4} aria-hidden /> : null}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="pc-sd-variant-table">
          <div className="pc-sd-variant-table-head">
            <h4>Price and stock</h4>
            <small>
              {rows.every((r) => r.stock === undefined || r.stock === null)
                ? "No stock entered yet"
                : `${totalStallStock(value)} in stock across ${rows.length} ${rows.length === 1 ? "choice" : "choices"}`}
            </small>
          </div>
          <p className="pc-sd-hint">Leave a price empty to use the item price. Stock 0 shows as sold out.</p>
          {rows.length > 1 ? (
            <div className="pc-sd-variant-row is-bulk">
              <strong>Fill every row</strong>
              <PriceInput value={bulkPrice} label="Price for every row" placeholder={currencyMark} onChange={setBulkPrice} />
              <StockInput value={bulkStock} label="Stock for every row" placeholder="Stock" onChange={setBulkStock} />
              <button
                type="button"
                className="pc-sd-btn is-secondary"
                disabled={bulkPrice === null && bulkStock === undefined}
                onClick={() => {
                  onChange({
                    ...value,
                    rows: rows.map((r) => ({
                      ...r,
                      ...(bulkPrice !== null ? { price: bulkPrice } : {}),
                      ...(bulkStock !== undefined ? { stock: bulkStock } : {}),
                    })),
                  });
                  setBulkPrice(null);
                  setBulkStock(undefined);
                }}
              >
                Fill
              </button>
            </div>
          ) : null}
          <div className="pc-sd-variant-row is-labels" aria-hidden="true">
            <span>{ready.map((g) => g.name.trim()).join(" / ")}</span>
            <span>Price</span>
            <span>Stock</span>
            <span />
          </div>
          {rows.map((row) => {
            const key = variantKey(row.options);
            const label = stallVariantLabel(row, ready);
            const sold = row.stock === 0;
            return (
              <div key={key} className={`pc-sd-variant-row${sold ? " is-sold" : ""}`}>
                <strong>{label}</strong>
                <PriceInput
                  value={row.price}
                  label={`Price for ${label}`}
                  placeholder={itemPriceLabel}
                  onChange={(price) => setRow(key, { price })}
                />
                <StockInput value={row.stock} label={`Stock for ${label}`} placeholder="Stock" onChange={(stock) => setRow(key, { stock })} />
                <button
                  type="button"
                  className="pc-sd-btn is-secondary"
                  aria-pressed={sold}
                  aria-label={`${label} is sold out`}
                  onClick={() => setRow(key, { stock: sold ? undefined : 0 })}
                >
                  Sold out
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      <StallConfirm
        open={pending !== null}
        title={pending?.what ? `Remove ${pending.what}?` : "Change these options?"}
        body={
          pending
            ? `${pending.count === 1 ? "1 combination" : `${pending.count} combinations`} with a price, stock or photo will go.`
            : ""
        }
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (pending) onChange(pending.next);
          setPending(null);
        }}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
