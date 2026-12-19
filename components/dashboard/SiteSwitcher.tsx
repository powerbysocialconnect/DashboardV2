"use client";

import { useId, useRef, useState } from "react";
import { Check, ChevronsUpDown, Globe, Loader2, Store, Tag } from "lucide-react";
import { switchActiveSite } from "@/lib/dashboard/activeStore";
import type { DashboardSite } from "@/lib/dashboard/ownerSites";
import { UNSAVED_CHANGES_MESSAGE } from "@/lib/dashboard/useUnsavedChangesWarning";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#F4B6A6]";

const skipWarning = (event: Event) => event.stopImmediatePropagation();

/**
 * Asks the open page whether it has unsaved changes, through the same
 * beforeunload warning that closing the tab uses. Asked before the switch, so
 * "Cancel" leaves both the page and the active site as they were.
 */
function mayLeavePage(): boolean {
  const check = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(check);
  return !check.defaultPrevented || window.confirm(UNSAVED_CHANGES_MESSAGE);
}

function SiteIcon({ type }: { type: DashboardSite["type"] }) {
  const Glyph = type === "Website" ? Globe : type === "Stall" ? Tag : Store;
  return <Glyph aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.6} />;
}

/** Sidebar control for an owner with more than one site. Opens in place, so it also works inside the phone menu. */
export function SiteSwitcher({ sites, activeId }: { sites: DashboardSite[]; activeId: string }) {
  const [open, setOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const active = sites.find((s) => s.id === activeId);

  if (sites.length < 2 || !active) return null;

  async function choose(site: DashboardSite) {
    if (switchingTo) return;
    if (site.id === activeId) {
      setOpen(false);
      toggle.current?.focus();
      return;
    }
    if (!mayLeavePage()) return;
    setError(null);
    setSwitchingTo(site.id);
    // Already answered above: do not ask a second time when the page reloads.
    window.addEventListener("beforeunload", skipWarning, true);
    const problem = await switchActiveSite(site.id);
    if (problem) {
      window.removeEventListener("beforeunload", skipWarning, true);
      setError(problem);
      setSwitchingTo(null);
    }
  }

  return (
    <div
      className="mb-4 overflow-hidden rounded-lg border border-[#49413C]"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        // Close the list first, not the phone menu around it.
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((was) => !was)}
        className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-[#2A2725] ${FOCUS}`}
      >
        <span className="text-[#F4B6A6]">
          <SiteIcon type={active.type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="sr-only">Switch site. Open now: </span>
          <span className="block truncate font-medium leading-snug text-white" title={active.name}>
            {active.name}
          </span>
          <span className="block text-sm leading-snug text-[#A8A29E]">{active.type}</span>
        </span>
        <ChevronsUpDown aria-hidden="true" className="h-4 w-4 shrink-0 text-[#A8A29E]" strokeWidth={1.6} />
      </button>
      <div id={listId} hidden={!open} className="border-t border-[#49413C]">
        <ul aria-label="Your sites" className="max-h-72 overflow-y-auto p-1">
          {sites.map((site) => {
            const current = site.id === activeId;
            return (
              <li key={site.id}>
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  disabled={switchingTo !== null}
                  onClick={() => choose(site)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-md px-2 py-2 text-left disabled:cursor-wait ${FOCUS} ${
                    current ? "bg-[#2A2725] text-white" : "text-[#D6D0CA] hover:bg-[#2A2725] hover:text-white"
                  }`}
                >
                  <SiteIcon type={site.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] font-medium leading-snug">{site.name}</span>
                    <span className="block text-[13px] leading-snug text-[#A8A29E]">
                      {site.type}
                      {site.closed ? ", closed" : ""}
                    </span>
                  </span>
                  {switchingTo === site.id ? (
                    <Loader2 aria-label="Opening" className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />
                  ) : current ? (
                    <Check aria-label="Open now" className="h-4 w-4 shrink-0 text-[#F4B6A6]" strokeWidth={2} />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        {error && (
          <p role="alert" className="border-t border-[#49413C] px-3 py-2 text-sm text-[#F4B6A6]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
