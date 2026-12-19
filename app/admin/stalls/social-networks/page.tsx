"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { StallConfirm } from "@/components/stalls/StallSheet";
import "@/components/stalls/stall-dashboard.css";
import type { StallSocialNetwork } from "@/lib/stalls/social";

export default function AdminStallSocialNetworksPage() {
  const [networks, setNetworks] = useState<StallSocialNetwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Add new network form state
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newPattern, setNewPattern] = useState("https://example.com/{handle}");
  const [newSvg, setNewSvg] = useState(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>'
  );
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<StallSocialNetwork | null>(null);

  async function loadNetworks() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/stalls/social-networks");
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not load social networks.");
      } else {
        setNetworks(json.networks ?? []);
      }
    } catch {
      setError("Network error while loading social networks.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNetworks();
  }, []);

  async function handleToggle(net: StallSocialNetwork) {
    setSavingId(net.id);
    try {
      const res = await fetch("/api/admin/stalls/social-networks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: net.id, enabled: !net.enabled }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setError(null);
        setNetworks((prev) => prev.map((n) => (n.id === net.id ? json.network : n)));
      } else {
        setError(json.error || "Could not save that network.");
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleUpdatePattern(net: StallSocialNetwork, urlPattern: string) {
    setSavingId(net.id);
    try {
      const res = await fetch("/api/admin/stalls/social-networks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: net.id, url_pattern: urlPattern }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setError(null);
        setNetworks((prev) => prev.map((n) => (n.id === net.id ? json.network : n)));
      } else {
        setError(json.error || "Could not save that network.");
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/stalls/social-networks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          slug: newSlug || undefined,
          url_pattern: newPattern,
          svg_markup: newSvg,
          enabled: true,
          sort_order: networks.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not add network.");
      } else {
        setNetworks((prev) => [...prev, json.network]);
        setNewName("");
        setNewSlug("");
        setNewPattern("https://example.com/{handle}");
      }
    } catch {
      setError("Network error while adding. What you typed is still here.");
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete(id: string) {
    setSavingId(id);
    try {
      const res = await fetch(`/api/admin/stalls/social-networks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setNetworks((prev) => prev.filter((n) => n.id !== id));
      } else {
        setError("Could not delete that network.");
      }
    } catch {
      setError("Network error while deleting.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Admin / Stalls
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-900">
          Social networks
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Manage the social networks available in the Stall seller editor. Add new networks with
          SVG icons and link patterns without deploying code.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {/* Add network form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <h2 className="text-base font-semibold text-neutral-900">Add social network</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium text-neutral-700">
            <span>Name</span>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Bandcamp"
              className="rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm min-h-11 w-full min-w-0"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-neutral-700">
            <span>Slug (optional)</span>
            <input
              type="text"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="bandcamp" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm min-h-11 w-full min-w-0"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-neutral-700">
            <span>Link pattern</span>
            <input
              type="text"
              required
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              placeholder="https://{handle}.bandcamp.com" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm min-h-11 w-full min-w-0"
            />
          </label>
        </div>
        <label className="mt-4 grid gap-1 text-sm font-medium text-neutral-700">
          <span>SVG icon markup</span>
          <textarea
            required
            rows={2}
            value={newSvg} autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={(e) => setNewSvg(e.target.value)}
            className="rounded-lg border border-neutral-300 px-3 py-2 font-mono text-base sm:text-xs w-full min-w-0"
          />
        </label>
        <div className="mt-4">
          <button
            type="submit"
            disabled={adding}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 sm:w-auto text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {adding ? "Adding..." : "Add network"}
          </button>
        </div>
      </form>

      {/* Networks list */}
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-neutral-900">
            Configured networks ({networks.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-5 text-sm text-neutral-500">Loading networks...</div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {networks.map((net) => (
              <div
                key={net.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5"
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-800 [&>svg]:h-5 [&>svg]:w-5"
                  dangerouslySetInnerHTML={{ __html: net.svg_markup }}
                />
                <div className="min-w-0 flex-1 sm:w-36 sm:flex-none">
                  <div className="text-sm font-semibold text-neutral-900">{net.name}</div>
                  <div className="text-xs text-neutral-500">{net.slug}</div>
                </div>
                <input
                  type="text"
                  defaultValue={net.url_pattern}
                  onBlur={(e) => {
                    if (e.target.value.trim() && e.target.value !== net.url_pattern) {
                      handleUpdatePattern(net, e.target.value.trim());
                    }
                  }}
                  aria-label={`${net.name} link pattern`} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  className="order-last min-h-11 w-full min-w-0 rounded-lg border border-neutral-300 px-3 font-mono text-base text-neutral-700 sm:order-none sm:w-auto sm:flex-1 sm:text-xs"
                />
                <button
                  type="button"
                  disabled={savingId === net.id}
                  onClick={() => handleToggle(net)}
                  aria-pressed={net.enabled}
                  className={`min-h-11 rounded-full px-4 py-1 text-xs font-semibold ${
                    net.enabled
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {net.enabled ? "Enabled" : "Disabled"}
                </button>
                <button
                  type="button"
                  disabled={savingId === net.id}
                  onClick={() => setDeleting(net)}
                  aria-label={`Delete ${net.name}`}
                  className="grid h-11 w-11 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <StallConfirm
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? "this network"}?`}
        body="Stalls that use it will stop showing it."
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void handleDelete(deleting.id);
        }}
      />
    </div>
  );
}
