"use client";

import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { exitAdminEditMode } from "@/lib/dashboard/activeStore";

/** Shown on every dashboard screen while an admin edits a client's store or stall. */
export function AdminEditBanner({
  storeName,
  entityLabel = "store",
}: {
  storeName: string;
  entityLabel?: "store" | "stall";
}) {
  const [leaving, setLeaving] = useState(false);
  const fallbackName = entityLabel === "stall" ? "this stall" : "this store";
  const saveCopy =
    entityLabel === "stall"
      ? " Changes save to the owner's stall and show in its History."
      : " Changes save to the client's store and show in its History.";
  return (
    <div
      role="status"
      className="sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#7A2E1C] bg-[#9A3B26] px-4 py-3 text-white sm:px-6 lg:px-8"
    >
      <ShieldCheck aria-hidden className="h-5 w-5 shrink-0" />
      <p className="min-w-0 flex-1 text-sm leading-snug">
        You&apos;re editing <strong className="font-semibold break-words">{storeName || fallbackName}</strong> as admin.
        <span className="hidden text-white/80 sm:inline">{saveCopy}</span>
      </p>
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void exitAdminEditMode();
        }}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md bg-white px-3 text-sm font-semibold text-[#141312] hover:bg-[#F5F3F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#9A3B26] disabled:opacity-70"
      >
        <LogOut aria-hidden className="h-4 w-4" />
        {leaving ? "Leaving..." : "Exit"}
      </button>
    </div>
  );
}

/** Plain notice for a screen an admin cannot use in admin mode. */
export function AdminEditNotice({ title, body, href, linkLabel }: { title: string; body: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 rounded-lg border border-[#E5E0DA] bg-white px-4 py-3 text-sm text-[#141312]">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-[#6B625D]">{body}</p>
      {href && linkLabel && (
        <a href={href} className="mt-2 inline-flex min-h-10 items-center font-semibold text-[#9A3B26] underline underline-offset-4">
          {linkLabel}
        </a>
      )}
    </div>
  );
}
