"use client";

import { useState } from "react";
import { Check, ChevronDown, MoreHorizontal, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSheetHost } from "@/components/stalls/sheetHost";
import { ADMIN_ICON, AdminMenu, AdminMenuItem, AdminMenuSeparator } from "@/components/stalls/StallAdminMenu";

/** Pieces shared by the Discount codes and Stall sale pages of the owner dashboard. */

export function PromoHead({ title, action, onAction }: { title: string; action?: string; onAction: () => void }) {
  return (
    <div className="pc-owner-head is-plain">
      <div className="pc-owner-head-text">
        <h1>{title}</h1>
      </div>
      {action ? (
        <button type="button" className="pc-owner-btn is-primary" onClick={onAction}>
          <Plus {...ADMIN_ICON} aria-hidden="true" />
          <span>{action}</span>
        </button>
      ) : null}
    </div>
  );
}

export function PromoTag({ live, children }: { live: boolean; children: string }) {
  return (
    <span className={`pc-owner-tag ${live ? "is-delivered" : "is-other"}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}

export function PromoMenu({
  name,
  active,
  busy,
  onEdit,
  onToggle,
  onDelete,
}: {
  name: string;
  active: boolean;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <AdminMenu
      label={`Actions for ${name}`}
      trigger={
        <button type="button" className="pc-owner-icon-btn pc-owner-promo-more" aria-label={`Actions for ${name}`}>
          <MoreHorizontal {...ADMIN_ICON} aria-hidden="true" />
        </button>
      }
    >
      <AdminMenuItem onSelect={onEdit}>Edit</AdminMenuItem>
      <AdminMenuItem onSelect={onToggle} disabled={busy}>
        {active ? "Switch off" : "Switch on"}
      </AdminMenuItem>
      <AdminMenuSeparator />
      <AdminMenuItem onSelect={onDelete} danger>
        Delete
      </AdminMenuItem>
    </AdminMenu>
  );
}

const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };

export const promoDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", DAY);

/** "21–28 Dec 2026", "28 Nov–3 Dec 2026" or both dates in full across years. */
export function promoRange(from: string, to: string | null): string {
  if (!to) return `From ${promoDate(from)}, no end date`;
  const a = new Date(from);
  const b = new Date(to);
  if (a.toDateString() === b.toDateString()) return promoDate(from);
  if (a.getFullYear() !== b.getFullYear()) return `${promoDate(from)}–${promoDate(to)}`;
  const start =
    a.getMonth() === b.getMonth() ? String(a.getDate()) : a.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${start}–${promoDate(to)}`;
}

/** A field that opens a tick list, for choosing several items or categories. */
export function PromoMultiSelect({
  labelledBy,
  options,
  selected,
  onToggle,
  placeholder,
  emptyText,
}: {
  labelledBy: string;
  options: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  placeholder: string;
  emptyText: string;
}) {
  const host = useSheetHost();
  const [open, setOpen] = useState(false);
  const chosen = options.filter((o) => selected.includes(o.id)).map((o) => o.name);
  const valueId = `${labelledBy}-value`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="pc-sd-select" aria-labelledby={`${labelledBy} ${valueId}`} aria-haspopup="dialog">
          <span id={valueId} className={chosen.length ? undefined : "is-empty"}>
            {chosen.length ? chosen.join(", ") : placeholder}
          </span>
          <ChevronDown {...ADMIN_ICON} size={14} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="pc-owner-multi" container={host} align="end" collisionPadding={12} aria-labelledby={labelledBy}>
        {options.length === 0 ? <p>{emptyText}</p> : null}
        {options.map((o) => {
          const on = selected.includes(o.id);
          return (
            <button key={o.id} type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(o.id)}>
              <i aria-hidden="true">{on ? <Check size={12} strokeWidth={2.4} /> : null}</i>
              <span>{o.name}</span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
