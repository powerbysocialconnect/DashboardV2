"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Send, Loader2, Palette, FileText, ExternalLink, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { ProjectNoteRow, ThreadUsageSummary } from "@/lib/messages/projectNotes";

interface AdminThreadPanelProps {
  storeId?: string | null;
  visionFormId?: string | null;
  storeName?: string;
  subdomain?: string | null;
  ownerEmail?: string | null;
  onReplySent?: () => void;
}

function parseAttachment(msg: string, explicitUrl?: string | null) {
  let attachmentUrl = explicitUrl || null;
  let text = msg || "";
  const match = text.match(/\n?\[Attachment:\s*(https?:\/\/[^\]]+)\]\s*$/i);
  if (match) {
    if (!attachmentUrl) attachmentUrl = match[1];
    text = text.slice(0, match.index).trim();
  }
  return { text, attachmentUrl };
}

export function AdminThreadPanel({
  storeId,
  visionFormId,
  storeName,
  subdomain,
  ownerEmail,
  onReplySent,
}: AdminThreadPanelProps) {
  const supabase = useMemo(() => createClient(), []);
  const [notes, setNotes] = useState<ProjectNoteRow[]>([]);
  const [usage, setUsage] = useState<ThreadUsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchThread = useCallback(async () => {
    if (!storeId && !visionFormId) return;
    try {
      const params = new URLSearchParams();
      if (storeId) params.set("storeId", storeId);
      if (visionFormId) params.set("visionFormId", visionFormId);
      const res = await fetch(`/api/admin/messages?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      setUsage(data.usage || null);
    } finally {
      setLoading(false);
    }
  }, [storeId, visionFormId]);

  const markCustomerRead = useCallback(async () => {
    if (!storeId && !visionFormId) return;
    const hasUnread = notes.some((n) => n.sender_role === "customer" && !n.is_read);
    if (!hasUnread) return;
    await fetch("/api/admin/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, visionFormId }),
    }).catch(() => {});
  }, [notes, storeId, visionFormId]);

  useEffect(() => {
    setLoading(true);
    fetchThread();
    const timer = setInterval(fetchThread, 15000);
    return () => clearInterval(timer);
  }, [fetchThread]);

  useEffect(() => {
    if (!storeId && !visionFormId) return;
    const filter = storeId
      ? `store_id=eq.${storeId}`
      : `vision_form_id=eq.${visionFormId}`;
    const channel = supabase
      .channel(`admin-thread-${storeId || visionFormId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "project_notes", filter },
        () => fetchThread()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, storeId, visionFormId, fetchThread]);

  useEffect(() => {
    markCustomerRead();
  }, [markCustomerRead]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [notes.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          visionFormId,
          message: reply,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to send reply");
      if (data.note) setNotes((prev) => [...prev, data.note]);
      setReply("");
      onReplySent?.();
    } catch (err: any) {
      setError(err?.message || "Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full border rounded-lg bg-card overflow-hidden">
      {/* Header with quick links */}
      <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3 bg-muted/20">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-base">{storeName || "Project Thread"}</h3>
            {usage && (
              <Badge variant="outline" className="text-xs uppercase">
                {usage.planKey} ·{" "}
                {usage.limit === null ? `${usage.used}/∞` : `${usage.used}/${usage.limit}`}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {subdomain ? `${subdomain}.pixeocommerce.com` : "Pre-store lead"}
            {ownerEmail ? ` · ${ownerEmail}` : ""}
          </p>
        </div>

        {storeId && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button asChild variant="outline" size="sm" className="h-8 text-xs">
              <Link href={`/admin/stores/${storeId}/theme-editor`}>
                <Palette className="h-3.5 w-3.5 mr-1" />
                Edit theme
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-8 text-xs">
              <Link href={`/admin/stores/${storeId}/pages`}>
                <FileText className="h-3.5 w-3.5 mr-1" />
                Pages
              </Link>
            </Button>
            {subdomain && (
              <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                <a
                  href={`https://${subdomain}.pixeocommerce.com`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1" />
                  Live store
                </a>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[320px] max-h-[520px]">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Loading thread...
          </div>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">
            No messages in this thread yet.
          </p>
        ) : (
          notes.map((n) => {
            const isAdmin = n.sender_role === "admin";
            const { text, attachmentUrl } = parseAttachment(n.message, n.attachment_url);
            const urgent = Boolean(n.is_urgent) || text.startsWith("[URGENT]");
            return (
              <div
                key={n.id}
                className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-lg px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                    isAdmin
                      ? "bg-primary text-primary-foreground"
                      : urgent
                      ? "bg-destructive/10 border border-destructive/40 text-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {urgent && (
                    <div className="flex items-center gap-1 text-destructive text-xs font-semibold mb-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      URGENT
                    </div>
                  )}
                  <p>{text.replace(/^\[URGENT\]\s*/i, "")}</p>
                  {attachmentUrl && (
                    <a
                      href={attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs underline"
                    >
                      <FileText className="h-3 w-3" />
                      View attachment
                    </a>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground mt-1 px-1">
                  {isAdmin ? "Admin" : "Merchant"} ·{" "}
                  {new Date(n.created_at).toLocaleString()}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Reply composer */}
      <form onSubmit={handleSend} className="p-3 border-t bg-background space-y-2">
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write an admin reply (emails the customer)..."
            rows={2}
            className="resize-none text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend(e);
              }
            }}
          />
          <Button type="submit" disabled={sending || !reply.trim()} className="self-end">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </form>
    </div>
  );
}
