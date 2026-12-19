"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChatView } from "@/lib/stalls/messaging";

const OFFLINE = "Check your connection and try again.";

/** Loads one chat, refreshes it every 15 seconds while the page is open, and sends actions. */
export function useChat(url: string | null, extra: Record<string, unknown> = {}) {
  const [chat, setChat] = useState<ChatView | null>(null);
  const [error, setError] = useState("");
  const [postUrl] = url ? url.split("?") : [null];

  const load = useCallback(async () => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setChat(json.chat);
        setError("");
      } else setError(json.error || OFFLINE);
    } catch {
      setError(OFFLINE);
    }
  }, [url]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const act = async (body: Record<string, unknown>): Promise<string | null> => {
    if (!postUrl) return OFFLINE;
    try {
      const res = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...extra, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        void load();
        return json.error || "Something went wrong. Please try again.";
      }
      setChat(json.chat);
      return null;
    } catch {
      return OFFLINE;
    }
  };

  return { chat, error, load, act };
}
