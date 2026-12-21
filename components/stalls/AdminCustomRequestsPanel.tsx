"use client";

import { useCallback, useEffect, useState } from "react";
import { StallFieldSelect } from "@/components/stalls/StallFieldSelect";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Status = "new" | "reviewing" | "quoted" | "closed";

interface Row {
  id: string;
  store_id: string;
  contact_email: string;
  summary: string;
  budget_range: string;
  deadline: string | null;
  reference_urls: string[];
  status: Status;
  admin_notes: string | null;
  created_at: string;
  stores: { name: string | null; subdomain: string | null; current_plan_name: string | null } | null;
}

const STATUS_LABEL: Record<Status, string> = { new: "New", reviewing: "Reviewing", quoted: "Quoted", closed: "Closed" };
const STATUSES = Object.keys(STATUS_LABEL) as Status[];

const FIELD =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-foreground";

function RequestCard({ row, onSaved, onError }: { row: Row; onSaved: (r: Row) => void; onError: (m: string) => void }) {
  const [status, setStatus] = useState<Status>(row.status);
  const [notes, setNotes] = useState(row.admin_notes ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = status !== row.status || notes.trim() !== (row.admin_notes ?? "");

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/stalls/custom-requests/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, admin_notes: notes }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(json.error || "Could not save this request.");
        return;
      }
      onSaved({ ...row, ...json.request });
    } catch {
      onError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div>
            <p className="font-semibold">{row.stores?.name || "Unnamed stall"}</p>
            <p className="break-words text-sm text-muted-foreground">
              {row.stores?.subdomain ? `${row.stores.subdomain} · ` : ""}
              {row.stores?.current_plan_name || "No plan"} ·{" "}
              {new Date(row.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </div>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Contact</dt>
              <dd className="truncate font-medium" title={row.contact_email}>{row.contact_email}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Budget</dt>
              <dd className="break-words font-medium">{row.budget_range}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Deadline</dt>
              <dd className="break-words font-medium">{row.deadline || "Flexible"}</dd>
            </div>
          </dl>
          <p className="whitespace-pre-wrap break-words text-sm">{row.summary}</p>
          {row.reference_urls.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {row.reference_urls.map((u) => (
                <li key={u} className="break-all">
                  <a href={u} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {u}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Status</span>
            <StallFieldSelect value={status} onValueChange={(v) => setStatus(v as Status)} aria-label="Status" options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Notes (only admins see these)</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              maxLength={2000}
              className={FIELD}
            />
          </label>
          <Button type="button" onClick={() => void save()} disabled={!dirty || saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** The admin inbox for custom stall requests: read, set a status, keep private notes. */
export function AdminCustomRequestsPanel({
  onNotice,
  onNewCount,
}: {
  onNotice: (message: string) => void;
  onNewCount?: (count: number) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/stalls/custom-requests", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not load custom stall requests.");
      setRows(json.requests as Row[]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load custom stall requests.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (rows) onNewCount?.(rows.filter((r) => r.status === "new").length);
  }, [rows, onNewCount]);

  const shown = rows?.filter((r) => filter === "all" || r.status === filter) ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {(["all", ...STATUSES] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`min-h-[40px] rounded-md border px-3 text-sm font-medium ${
              filter === key ? "border-foreground bg-foreground text-background" : "border-input bg-background hover:bg-muted"
            }`}
          >
            {key === "all" ? "All" : STATUS_LABEL[key]}
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {rows === null && !error ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : shown.length === 0 && rows ? (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            {rows.length === 0 ? "No custom stall requests yet." : "No requests with this status."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((row) => (
            <RequestCard
              key={row.id}
              row={row}
              onError={setError}
              onSaved={(updated) => {
                setRows((prev) => prev?.map((r) => (r.id === updated.id ? updated : r)) ?? prev);
                setError("");
                onNotice("Request saved.");
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
