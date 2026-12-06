"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MessageSquare, Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminThreadPanel } from "@/components/admin/AdminThreadPanel";

interface InboxThread {
  key: string;
  storeId: string | null;
  visionFormId: string | null;
  storeName: string;
  subdomain: string | null;
  ownerEmail: string | null;
  planKey: string;
  used: number;
  limit: number | null;
  unreadCount: number;
  hasUrgent: boolean;
  lastMessage: string;
  lastSenderRole: "admin" | "customer";
  lastAt: string;
}

export default function AdminMessagesPage() {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"all" | "domain">("all");
  const [loading, setLoading] = useState(true);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/messages", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: InboxThread[] = Array.isArray(data.threads) ? data.threads : [];
      setThreads(list);
      setSelectedKey((prev) => prev || list[0]?.key || null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
    const timer = setInterval(fetchThreads, 15000);
    return () => clearInterval(timer);
  }, [fetchThreads]);

  const visibleThreads =
    filterMode === "domain"
      ? threads.filter((t) => t.lastMessage.toLowerCase().includes("[domain]"))
      : threads;

  const selected = visibleThreads.find((t) => t.key === selectedKey) || visibleThreads[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Messages Inbox</h1>
          <p className="text-sm text-muted-foreground">
            Unified customer threads across PixeoCommerce and Shopi, sorted urgent &amp; unread first.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={filterMode === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterMode("all")}
          >
            All
          </Button>
          <Button
            variant={filterMode === "domain" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilterMode("domain")}
          >
            Domain
          </Button>
          <Button variant="outline" size="sm" onClick={fetchThreads}>
            <RefreshCw className="h-4 w-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Loading inbox...
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
          <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-40" />
          No customer message threads yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 min-w-0 border rounded-lg divide-y bg-card max-h-[660px] overflow-y-auto">
            {visibleThreads.map((t) => {
              const active = t.key === selectedKey;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSelectedKey(t.key)}
                  className={`w-full text-left p-4 transition-colors hover:bg-muted/40 ${
                    active ? "bg-muted/60" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-sm truncate">{t.storeName}</span>
                      {t.hasUrgent && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          <AlertTriangle className="h-2.5 w-2.5 mr-1" />
                          Urgent
                        </Badge>
                      )}
                      {t.unreadCount > 0 && (
                        <Badge className="text-[10px] shrink-0">{t.unreadCount} new</Badge>
                      )}
                    </div>
                    <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                      {t.planKey} · {t.limit === null ? `${t.used}/∞` : `${t.used}/${t.limit}`}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {t.subdomain ? `${t.subdomain}.pixeocommerce.com` : "No store yet"}
                    {t.ownerEmail ? ` · ${t.ownerEmail}` : ""}
                  </p>
                  <p className="text-xs text-foreground/80 mt-2 line-clamp-2">
                    <span className="text-muted-foreground">
                      {t.lastSenderRole === "admin" ? "You: " : "Customer: "}
                    </span>
                    {t.lastMessage}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 min-w-0">
            {selected ? (
              <AdminThreadPanel
                storeId={selected.storeId}
                visionFormId={selected.visionFormId}
                storeName={selected.storeName}
                subdomain={selected.subdomain}
                ownerEmail={selected.ownerEmail}
                onReplySent={fetchThreads}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
