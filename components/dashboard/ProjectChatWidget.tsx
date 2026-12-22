"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  MessageSquare,
  X,
  Send,
  Paperclip,
  AlertTriangle,
  Loader2,
  Clock,
  FileText,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useSaveBarOffset } from "@/lib/dashboard/useSaveBarOffset";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProjectNoteRow, ThreadUsageSummary } from "@/lib/messages/projectNotes";

interface ProjectChatWidgetProps {
  storeId?: string;
  mode?: "floating" | "embedded";
  onUnreadChange?: (count: number) => void;
  /** What the owner calls their site, when it is not a store or website (a stall). */
  siteWord?: string;
  /** Words only: no file attachments. */
  plain?: boolean;
}

function parseAttachmentFromMessage(msg: string, explicitUrl?: string | null): {
  text: string;
  attachmentUrl: string | null;
} {
  let attachmentUrl = explicitUrl || null;
  let text = msg || "";
  const match = text.match(/\n?\[Attachment:\s*(https?:\/\/[^\]]+)\]\s*$/i);
  if (match) {
    if (!attachmentUrl) attachmentUrl = match[1];
    text = text.slice(0, match.index).trim();
  }
  return { text, attachmentUrl };
}

export function ProjectChatWidget({
  storeId,
  mode = "floating",
  onUnreadChange,
  siteWord,
  plain = false,
}: ProjectChatWidgetProps) {
  const w = useSiteWords();
  const site = siteWord ?? w.site;
  const supabase = useMemo(() => createClient(), []);
  // Each mounted widget needs its own realtime topic: two widgets sharing one
  // topic make the second .on() throw after the first .subscribe().
  const channelInstanceId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [open, setOpen] = useState(mode === "embedded");
  // Sit above a page's save bar so it never covers Save (founder, 15 Dec 2026).
  const saveBarOffset = useSaveBarOffset(mode === "floating");
  const [notes, setNotes] = useState<ProjectNoteRow[]>([]);
  const [usage, setUsage] = useState<ThreadUsageSummary | null>(null);
  const [resolvedStoreId, setResolvedStoreId] = useState<string | null>(storeId ?? null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [isUrgent, setIsUrgent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const unreadCount = useMemo(
    () => notes.filter((n) => n.sender_role === "admin" && !n.is_read).length,
    [notes]
  );

  useEffect(() => {
    onUnreadChange?.(unreadCount);
  }, [unreadCount, onUnreadChange]);

  // Without a storeId the server opens the active site. Stay on that one, so a
  // switch in another tab never swaps the thread under the reader.
  const openedStoreId = useRef<string | null>(null);

  const fetchThread = useCallback(async () => {
    try {
      const threadStoreId = storeId ?? openedStoreId.current;
      const qs = threadStoreId ? `?storeId=${encodeURIComponent(threadStoreId)}` : "";
      const res = await fetch(`/api/dashboard/messages${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotes(Array.isArray(data.notes) ? data.notes : []);
      setUsage(data.usage || null);
      if (data.storeId) {
        openedStoreId.current = data.storeId;
        setResolvedStoreId(data.storeId);
      }
    } catch {
      // Keep polling silently
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  const markAdminNotesRead = useCallback(async () => {
    if (unreadCount === 0) return;
    try {
      await fetch("/api/dashboard/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: resolvedStoreId || storeId }),
      });
      setNotes((prev) =>
        prev.map((n) => (n.sender_role === "admin" ? { ...n, is_read: true } : n))
      );
    } catch {
      // Ignore
    }
  }, [unreadCount, resolvedStoreId, storeId]);

  useEffect(() => {
    fetchThread();
    const timer = setInterval(fetchThread, 15000);
    return () => clearInterval(timer);
  }, [fetchThread]);

  useEffect(() => {
    if (!resolvedStoreId) return;
    const channel = supabase
      .channel(`project-notes-store-${resolvedStoreId}-${channelInstanceId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "project_notes",
          filter: `store_id=eq.${resolvedStoreId}`,
        },
        () => {
          fetchThread();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, resolvedStoreId, fetchThread, channelInstanceId]);

  useEffect(() => {
    if ((open || mode === "embedded") && unreadCount > 0) {
      markAdminNotesRead();
    }
  }, [open, mode, unreadCount, markAdminNotesRead]);

  useEffect(() => {
    if (open || mode === "embedded") {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [notes.length, open, mode]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (resolvedStoreId || storeId) {
        fd.append("storeId", (resolvedStoreId || storeId)!);
      }
      const res = await fetch("/api/dashboard/messages/attachment", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Attachment upload failed");
      }
      setAttachmentUrl(data.url);
    } catch (err: any) {
      setError(err?.message || "Attachment upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!draft.trim() && !attachmentUrl) return;
    setError(null);
    setSending(true);
    try {
      const res = await fetch("/api/dashboard/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: resolvedStoreId || storeId,
          message: draft,
          attachmentUrl,
          isUrgent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to send message");
      }
      if (data.note) {
        setNotes((prev) => [...prev, data.note]);
      }
      if (data.usage) {
        setUsage(data.usage);
      }
      setDraft("");
      setAttachmentUrl(null);
      setIsUrgent(false);
    } catch (err: any) {
      setError(err?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const atLimit = Boolean(usage?.atLimit);
  const canType = !atLimit || isUrgent;
  const remainingText =
    usage && usage.limit !== null
      ? `${usage.remaining} of ${usage.limit} messages left this month · resets ${usage.resetsLabel}`
      : "Unlimited messages on your plan";

  const panel = (
    <Card
      className={
        mode === "embedded"
          ? "flex flex-col h-[620px] border"
          : "w-[360px] max-w-[calc(100vw-2.5rem)] sm:w-[400px] h-[520px] max-h-[calc(100dvh-2.5rem)] flex flex-col shadow-2xl border"
      }
    >
      <CardHeader className="py-3 px-4 border-b flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            PixeoCommerce Support
          </CardTitle>
          {usage?.replyTime && (
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
              <Clock className="h-3 w-3" />
              Reply time: {usage.replyTime}
            </p>
          )}
        </div>
        {mode === "floating" && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </CardHeader>

      <CardContent data-chat-body className="flex-1 flex flex-col p-0 overflow-hidden">
        {/* Thread */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/20">
          {loading ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Loading messages...
            </div>
          ) : notes.length === 0 ? (
            <div className="text-center text-xs text-muted-foreground py-12">
              Need a {site} tweak, page update, or help? Send us a message below.
            </div>
          ) : (
            notes.map((n) => {
              const isCustomer = n.sender_role === "customer";
              const { text, attachmentUrl: fileUrl } = parseAttachmentFromMessage(
                n.message,
                n.attachment_url
              );
              const urgent = Boolean(n.is_urgent) || text.startsWith("[URGENT]");
              return (
                <div
                  key={n.id}
                  className={`flex flex-col ${isCustomer ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                      isCustomer
                        ? "bg-primary text-primary-foreground"
                        : "bg-background border text-foreground"
                    }`}
                  >
                    {urgent && (
                      <Badge variant="destructive" className="mb-1 text-[10px]">
                        URGENT
                      </Badge>
                    )}
                    <p className="break-words">{text.replace(/^\[URGENT\]\s*/i, "")}</p>
                    {fileUrl && (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-xs underline opacity-90"
                      >
                        <FileText className="h-3 w-3" />
                        View attachment
                      </a>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 px-1">
                    {isCustomer ? "You" : "Pixeo Team"} ·{" "}
                    {new Date(n.created_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Composer */}
        <div data-chat-composer className="border-t bg-background p-3 space-y-2">
          {error && (
            <div className="text-xs text-destructive bg-destructive/10 px-2.5 py-1.5 rounded">
              {error}
            </div>
          )}

          {usage?.nearLimit && !atLimit && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                You&apos;re nearing your monthly message limit ({usage.remaining} left).
              </span>
            </div>
          )}

          {atLimit && !isUrgent ? (
            <div className="rounded-md border bg-muted/40 p-3 space-y-2.5">
              <p className="text-xs text-foreground">
                You&apos;ve used this month&apos;s messages. Upgrade for more, or we&apos;ll reply
                to your open messages as normal.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="h-7 text-xs">
                  <Link href="/dashboard/billing">Upgrade plan</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                  <a href="mailto:support@pixeocommerce.com">Email support</a>
                </Button>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer pt-1">
                <Checkbox
                  checked={isUrgent}
                  onCheckedChange={(v) => setIsUrgent(Boolean(v))}
                />
                <span>My {siteWord ?? "store"} is down or a payment failed</span>
              </label>
            </div>
          ) : (
            <form onSubmit={handleSend} className="space-y-2">
              {attachmentUrl && (
                <div className="flex items-center justify-between text-xs bg-muted px-2.5 py-1 rounded">
                  <span className="truncate">Attachment ready</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground ml-2"
                    onClick={() => setAttachmentUrl(null)}
                  >
                    Remove
                  </button>
                </div>
              )}

              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  isUrgent
                    ? "Describe the urgent outage or payment issue..."
                    : "Write a message to our team..."
                }
                rows={2}
                className="text-sm resize-none"
                disabled={!canType || sending}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {plain ? null : (
                    <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs"
                    disabled={uploading || sending}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Paperclip className="h-3.5 w-3.5" />
                    )}
                    <span className="ml-1">Attach</span>
                  </Button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    className="hidden"
                    onChange={handleUpload}
                  />

                    </>
                  )}
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={isUrgent}
                      onCheckedChange={(v) => setIsUrgent(Boolean(v))}
                    />
                    <span>Urgent ({usage?.urgentUsed ?? 0}/{usage?.urgentLimit ?? 3})</span>
                  </label>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  className="h-8 px-3 text-xs"
                  disabled={sending || (!draft.trim() && !attachmentUrl)}
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span className="ml-1">Send</span>
                </Button>
              </div>
            </form>
          )}

          <p className="text-[11px] text-muted-foreground">{remainingText}</p>
        </div>
      </CardContent>
    </Card>
  );

  if (mode === "embedded") {
    return panel;
  }

  return (
    <div
      className="fixed bottom-5 right-5 z-50 transition-[bottom] duration-200"
      style={saveBarOffset > 0 ? { bottom: saveBarOffset + 12 } : undefined}
      data-lifted={saveBarOffset > 0 ? "true" : "false"}
    >
      {open ? (
        panel
      ) : (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="h-12 rounded-md px-4 shadow-lg relative"
        >
          <MessageSquare className="h-4 w-4 mr-2" />
          Messages
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="ml-2 h-5 min-w-5 px-1.5 rounded-md text-[10px]"
            >
              {unreadCount}
            </Badge>
          )}
        </Button>
      )}
    </div>
  );
}
