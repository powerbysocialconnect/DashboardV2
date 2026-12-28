"use client";

import { useState, type FormEvent } from "react";
import {
  NEWSLETTER_PREVIEW_MESSAGE,
  NEWSLETTER_SUCCESS_MESSAGE,
} from "@/lib/newsletter/messages";

export const DEFAULT_NEWSLETTER_CONSENT =
  "By signing up, you agree to receive email updates. You can ask to be removed at any time.";

export interface UseNewsletterSignupOptions {
  storeId?: string | null;
  subdomain?: string | null;
  isPreview?: boolean;
  action?: string;
  fieldName?: string;
  consentText?: string;
  previewMessage?: string;
  invalidEmailMessage?: string;
}

export function useNewsletterSignup(opts: UseNewsletterSignupOptions) {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "preview" | "success" | "error" | "full">("idle");
  const [message, setMessage] = useState("");

  const clearFeedback = () => {
    if (status !== "idle") {
      setStatus("idle");
      setMessage("");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (opts.isPreview) {
      setStatus("preview");
      setMessage(opts.previewMessage || NEWSLETTER_PREVIEW_MESSAGE);
      return;
    }

    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus("error");
      setMessage(opts.invalidEmailMessage || "Please enter a valid email address.");
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    setMessage("");

    try {
      const sourcePage =
        typeof window !== "undefined" ? window.location.pathname || "/" : "/";
      const res = await fetch("/api/storefront/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: opts.storeId ?? null,
          subdomain: opts.subdomain ?? null,
          email: trimmed,
          consentText: (opts.consentText || DEFAULT_NEWSLETTER_CONSENT).trim(),
          sourcePage,
          pc_hp: honeypot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.full ? "full" : "error");
        setMessage(
          typeof data?.error === "string" && data.error
            ? data.error
            : "Could not save your sign-up right now. Please try again."
        );
        return;
      }

      setStatus("success");
      setMessage(
        typeof data?.message === "string" && data.message
          ? data.message
          : NEWSLETTER_SUCCESS_MESSAGE
      );
      setEmail("");

      // Optional advanced forward to the owner's external email tool (browser-side, no-cors, no new tab).
      if (opts.action && !honeypot.trim()) {
        const body = new URLSearchParams();
        body.set(opts.fieldName || "email", trimmed);
        void fetch(opts.action, {
          method: "POST",
          mode: "no-cors",
          body,
        }).catch(() => {});
      }
    } catch {
      setStatus("error");
      setMessage("Could not save your sign-up right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const honeypotProps = {
    type: "text" as const,
    name: "pc_hp",
    value: honeypot,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setHoneypot(e.target.value),
    tabIndex: -1,
    autoComplete: "off",
    "aria-hidden": true as const,
    style: {
      position: "absolute" as const,
      left: "-9999px",
      width: "1px",
      height: "1px",
      opacity: 0,
      pointerEvents: "none" as const,
    },
  };

  return {
    email,
    setEmail: (val: string) => {
      setEmail(val);
      clearFeedback();
    },
    submitting,
    status,
    message,
    handleSubmit,
    honeypotProps,
  };
}
