"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, Mail, Search, Trash2 } from "lucide-react";
import type { SubscriberUsageState } from "@/lib/newsletter/limits";

interface SubscriberRow {
  id: string;
  email: string;
  consent_text: string;
  consented_at: string;
  source_page: string;
  created_at: string;
}

const joinedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Owners read "Home page", not "/", and "About us", not "/pages/about-us". */
function pageName(path: string): string {
  const last = (path || "/").split(/[?#]/)[0].split("/").filter(Boolean).pop();
  if (!last) return "Home page";
  let words = last;
  try {
    words = decodeURIComponent(last);
  } catch {
    // Keep the raw text when the address is not valid.
  }
  words = words.replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Home page";
}

interface SubscribersManagerProps {
  storeId: string;
  kind: "store" | "website" | "stall";
  billingHref: string;
}

const SITE_NOUN: Record<SubscribersManagerProps["kind"], string> = {
  store: "store",
  website: "website",
  stall: "stall",
};

const VISITOR_NOUN: Record<SubscribersManagerProps["kind"], string> = {
  store: "customers",
  website: "visitors",
  stall: "visitors",
};

export function SubscribersManager({ storeId, kind, billingHref }: SubscribersManagerProps) {
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [usage, setUsage] = useState<SubscriberUsageState>({
    count: 0,
    limit: null,
    remaining: null,
    isFull: false,
    isNearLimit: false,
    percentUsed: null,
  });
  const [filteredCount, setFilteredCount] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadSubscribers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (debouncedSearch) params.set("q", debouncedSearch);
      const res = await fetch(`/api/dashboard/stores/${storeId}/subscribers?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error || "Could not load subscribers.");
        return;
      }
      setSubscribers(Array.isArray(json.subscribers) ? json.subscribers : []);
      setFilteredCount(Number(json.filteredCount) || 0);
      setPageSize(Number(json.pageSize) || 25);
      if (json.usage) setUsage(json.usage);
    } catch {
      setError("Could not load subscribers.");
    } finally {
      setLoading(false);
    }
  }, [storeId, page, debouncedSearch]);

  useEffect(() => {
    void loadSubscribers();
  }, [loadSubscribers]);

  const handleDelete = async (subscriberId: string) => {
    setDeletingId(subscriberId);
    setError("");
    try {
      const res = await fetch(
        `/api/dashboard/stores/${storeId}/subscribers?subscriberId=${encodeURIComponent(subscriberId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json?.error || "Could not remove subscriber.");
        return;
      }
      setConfirmDeleteId(null);
      await loadSubscribers();
    } catch {
      setError("Could not remove subscriber.");
    } finally {
      setDeletingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const siteNoun = SITE_NOUN[kind];
  const visitorNoun = VISITOR_NOUN[kind];
  const countLabel = loading
    ? "Loading…"
    : usage.limit !== null
      ? `${usage.count.toLocaleString()} of ${usage.limit.toLocaleString()} used`
      : `${usage.count.toLocaleString()} ${usage.count === 1 ? "subscriber" : "subscribers"}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#141312]">Subscribers</h1>
          <p className="mt-1 text-sm text-[#6B625D]">
            People who signed up for updates on your {siteNoun}.
          </p>
        </div>
        <a
          href={`/api/dashboard/stores/${storeId}/subscribers?format=csv`}
          download="subscribers.csv"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#E5E0DA] bg-white px-4 py-2 text-sm font-medium text-[#141312] transition-colors hover:bg-[#F5F3F1]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download CSV
        </a>
      </div>

      {/* Allowance summary */}
      <div className="rounded-xl border border-[#E5E0DA] bg-white p-5 shadow-[0_2px_8px_rgba(20,19,18,0.03)]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-[#6B625D]" aria-hidden="true" />
            <span className="text-sm font-medium text-[#141312]">Newsletter list</span>
          </div>
          <span className="text-sm font-semibold tabular-nums text-[#141312]">
            {countLabel}
          </span>
        </div>

        {usage.limit !== null ? (
          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-sm bg-[#EDE9E5]">
              <div
                className={
                  usage.isFull
                    ? "h-full bg-[#A32929] transition-all"
                    : usage.isNearLimit
                    ? "h-full bg-[#B45309] transition-all"
                    : "h-full bg-[#141312] transition-all"
                }
                style={{ width: `${Math.min(100, usage.percentUsed ?? 0)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-[#6B625D]">
              {usage.isFull
                ? "0 spaces left on your current plan."
                : `${usage.remaining?.toLocaleString() ?? 0} spaces left on your current plan.`}
            </p>
          </div>
        ) : loading ? null : (
          <p className="mt-1.5 text-xs text-[#6B625D]">Unlimited subscriber storage on your plan.</p>
        )}

        {usage.isFull ? (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-[#F3D2D2] bg-[#FDF4F4] p-3.5 text-sm text-[#7F1D1D] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Your subscriber list is full ({usage.count.toLocaleString()} of{" "}
                {usage.limit?.toLocaleString()} used). New sign-ups are paused until you upgrade or
                remove someone.
              </span>
            </div>
            <Link
              href={billingHref}
              className="shrink-0 font-semibold underline underline-offset-2"
            >
              Upgrade plan
            </Link>
          </div>
        ) : usage.isNearLimit ? (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-[#F3DEC0] bg-[#FFFBEB] p-3.5 text-sm text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                You have used {usage.count.toLocaleString()} of {usage.limit?.toLocaleString()}{" "}
                subscriber spaces ({usage.percentUsed}%).
              </span>
            </div>
            <Link
              href={billingHref}
              className="shrink-0 font-semibold underline underline-offset-2"
            >
              Upgrade plan
            </Link>
          </div>
        ) : null}
      </div>

      {/* Search & List */}
      <div className="rounded-xl border border-[#E5E0DA] bg-white shadow-[0_2px_8px_rgba(20,19,18,0.03)]">
        <div className="border-b border-[#E5E0DA] p-4">
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756D67]"
              aria-hidden="true"
            />
            <input
              type="text"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email address"
              aria-label="Search subscribers by email address"
              className="block h-10 w-full rounded-lg border border-[#B8AEA7] bg-white pl-9 pr-3 text-sm text-[#141312] outline-none placeholder:text-[#756D67] focus:border-[#141312]"
            />
          </div>
        </div>

        {error ? (
          <div className="border-b border-[#E5E0DA] bg-[#FDF4F4] px-4 py-3 text-sm text-[#A32929]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-10 w-full animate-pulse rounded-md bg-[#EDE9E5]" />
            <div className="h-10 w-full animate-pulse rounded-md bg-[#EDE9E5]" />
            <div className="h-10 w-full animate-pulse rounded-md bg-[#EDE9E5]" />
          </div>
        ) : subscribers.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Mail className="mx-auto h-8 w-8 text-[#9E948E]" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-[#141312]">
              {debouncedSearch ? "No matching subscribers" : "No subscribers yet"}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#6B625D]">
              {debouncedSearch
                ? `No email addresses matched "${debouncedSearch}".`
                : `When ${visitorNoun} join your newsletter on your ${siteNoun}, they will appear here.`}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E0DA] bg-[#FAF9F7] text-xs font-medium uppercase tracking-wider text-[#6B625D]">
                  <tr>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Date joined</th>
                    <th className="px-4 py-3">Signed up on</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0DA]">
                  {subscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3 font-medium text-[#141312]">{sub.email}</td>
                      <td className="px-4 py-3 text-[#6B625D]">{joinedOn(sub.consented_at)}</td>
                      <td className="px-4 py-3 text-[#6B625D]">{pageName(sub.source_page)}</td>
                      <td className="px-4 py-3 text-right">
                        {confirmDeleteId === sub.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === sub.id}
                              onClick={() => void handleDelete(sub.id)}
                              className="rounded-md bg-[#A32929] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#881F1F] disabled:opacity-50"
                            >
                              {deletingId === sub.id ? "Removing..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-[#E5E0DA] bg-white px-2.5 py-1 text-xs font-medium text-[#141312] hover:bg-[#F5F3F1]"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(sub.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E0DA] bg-white px-2.5 py-1 text-xs font-medium text-[#6B625D] hover:border-[#A32929] hover:text-[#A32929]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards (390px) */}
            <div className="divide-y divide-[#E5E0DA] md:hidden">
              {subscribers.map((sub) => (
                <div key={sub.id} className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-all text-sm font-medium text-[#141312]">{sub.email}</p>
                      <p className="mt-1 text-xs text-[#6B625D]">Joined {joinedOn(sub.consented_at)}</p>
                      <p className="mt-0.5 text-xs text-[#6B625D]">{pageName(sub.source_page)}</p>
                    </div>
                    {confirmDeleteId === sub.id ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === sub.id}
                          onClick={() => void handleDelete(sub.id)}
                          className="rounded-md bg-[#A32929] min-h-11 px-3 text-xs font-medium text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-[#E5E0DA] bg-white min-h-11 px-3 text-xs font-medium text-[#141312]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sub.id)}
                        className="shrink-0 rounded-md border border-[#E5E0DA] bg-white min-h-11 px-3 text-xs font-medium text-[#6B625D]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-[#E5E0DA] px-4 py-3 text-sm text-[#6B625D]">
                <span>
                  Page {page + 1} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="rounded-md border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#141312] disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-md border border-[#E5E0DA] bg-white px-3 py-1.5 text-xs font-medium text-[#141312] disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
