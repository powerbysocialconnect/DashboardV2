"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Search, Store as StoreIcon } from "lucide-react";
import type { FindStoreCandidate } from "@/lib/admin/findStore";

export function AdminStoreCommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FindStoreCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/stores/find?q=${encodeURIComponent(query.trim())}&limit=10`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          setResults(data.stores || []);
        }
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="overflow-hidden p-0 shadow-lg w-[calc(100vw-2rem)] max-w-lg">
        <DialogTitle className="sr-only">Jump to store</DialogTitle>
        <Command shouldFilter={false} className="w-full">
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Jump to store by subdomain, domain, email, or name…"
              className="flex h-11 w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Command.List className="max-h-[320px] overflow-y-auto p-2">
            {loading && (
              <div className="py-6 text-center text-xs text-muted-foreground">
                Searching stores…
              </div>
            )}
            {!loading && query.trim() && results.length === 0 && (
              <Command.Empty className="py-6 text-center text-xs text-muted-foreground">
                No matching stores found.
              </Command.Empty>
            )}
            {!loading && !query.trim() && (
              <div className="py-6 text-center text-xs text-muted-foreground">
                Type a subdomain, custom domain, owner email, or store name (⌘K).
              </div>
            )}
            {results.map((store) => (
              <Command.Item
                key={store.id}
                value={store.id}
                onSelect={() => {
                  setOpen(false);
                  setQuery("");
                  router.push(`/admin/stores/${store.id}`);
                }}
                className="flex cursor-pointer items-center justify-between rounded-md px-3 py-2.5 text-sm aria-selected:bg-accent"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <StoreIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{store.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {store.subdomain}
                      {store.ownerEmail ? ` · ${store.ownerEmail}` : ""}
                    </p>
                  </div>
                </div>
                <span className="ml-2 shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase font-medium">
                  {store.theme_code}
                </span>
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
