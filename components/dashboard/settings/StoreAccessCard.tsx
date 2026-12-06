"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ExternalLink, Eye, EyeOff, Globe, LockKeyhole, Power } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getEffectiveState, isPasswordProtected, type StoreStateFields } from "@/lib/stores/storeState";
import type { AccessMode } from "@/lib/storefront/access";
import { cn } from "@/lib/utils";

type Visibility = AccessMode | "offline";
export type StoreAccessSettings = StoreStateFields & {
  id: string;
  subdomain: string;
  custom_storefront_url: string | null;
  disabled_reason?: string | null;
  storefront_page?: { headline?: string; message?: string } | null;
};

const visibilityOptions = [
  { value: "public", label: "Public", description: "Anyone can visit your storefront.", icon: Globe },
  { value: "password", label: "Password protected", description: "Visitors need a password. Checkout is paused.", icon: LockKeyhole },
  { value: "offline", label: "Offline", description: "Visitors see an unavailable page.", icon: Power },
] as const;

interface StoreAccessCardProps {
  store: StoreAccessSettings;
  onAccessUpdate: (patch: { access_mode: AccessMode; storefront_page?: { headline: string; message: string } }) => void;
  onOffline: () => Promise<void>;
  onReopen: () => Promise<void>;
}

export function StoreAccessCard({ store, onAccessUpdate, onOffline, onReopen }: StoreAccessCardProps) {
  const id = useId();
  const passwordInput = useRef<HTMLInputElement>(null);
  const state = getEffectiveState(store);
  const savedMode = isPasswordProtected(store) ? "password" : "public";
  const currentMode = state === "disabled" || state === "suspended_unpaid" ? "offline" : savedMode;
  const [lockConfirmation, setLockConfirmation] = useState<{ generate: boolean } | null>(null);
  const [selection, setSelection] = useState<Visibility | null>(null);
  const mode = selection ?? currentMode;
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [headline, setHeadline] = useState(store.storefront_page?.headline ?? "");
  const [message, setMessage] = useState(store.storefront_page?.message ?? "");
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<{ publishBlock: string | null; hasPassword: boolean; canReveal: boolean } | null>(null);
  const [statusError, setStatusError] = useState("");
  const [statusRevision, setStatusRevision] = useState(0);
  const accessUrl = `/api/dashboard/stores/${store.id}/access`;

  useEffect(() => {
    const controller = new AbortController();
    async function loadStatus() {
      try {
        const response = await fetch(accessUrl, { signal: controller.signal, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not check storefront access.");
        if (!controller.signal.aborted) {
          setStatus(result);
          setStatusError("");
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setStatus(null);
          setStatusError(error instanceof Error ? error.message : "Could not check storefront access.");
        }
      }
    }
    void loadStatus();
    return () => controller.abort();
  }, [accessUrl, statusRevision]);

  const publishBlock = status?.publishBlock ?? statusError;
  const canGoPublic = Boolean(status && !publishBlock);

  const hasPasswordFieldsChanged =
    headline !== (store.storefront_page?.headline ?? "") ||
    message !== (store.storefront_page?.message ?? "");
  const canReopen = state === "disabled" && (!store.disabled_reason || store.disabled_reason === "owner_request");
  const canChangeMode = state !== "trashed" && state !== "suspended_unpaid" && state !== "disabled";
  const canEditPassword = state !== "trashed";
  const lockWarning = publishBlock || "We could not confirm that you can make your store public again.";
  const storefrontUrl = store.custom_storefront_url
    ? /^https?:\/\//i.test(store.custom_storefront_url)
      ? store.custom_storefront_url
      : `https://${store.custom_storefront_url}`
    : `https://${store.subdomain}.pixeocommerce.com`;

  function selectMode(value: Visibility) {
    setSelection(value);
    setGeneratedPassword("");
    setPassword("");
    setVisible(false);
    setError("");
  }

  async function runChange(change: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await change();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update store access.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAccess(nextMode: AccessMode, generate = false, confirmed = false) {
    if (busy || (nextMode === "public" && !canGoPublic)) return;
    if (nextMode === "password" && !generate) {
      if (!password && !status?.hasPassword && savedMode !== "password") {
        setError("Enter a password or choose Generate.");
        return;
      }
      if (password && password.length < 10) {
        setError("Use at least 10 characters for your password.");
        return;
      }
    }

    if (nextMode === "password" && savedMode === "public" && !canGoPublic && !confirmed) {
      setLockConfirmation({ generate });
      return;
    }

    setGeneratedPassword("");
    await runChange(async () => {
      const page = { headline: headline.trim(), message: message.trim() };
      const response = await fetch(accessUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          nextMode === "public"
            ? { mode: nextMode }
            : {
                mode: nextMode,
                ...page,
                ...(generate ? { generate: true } : password ? { password } : {}),
              },
        ),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        if (response.status === 403 && nextMode === "public") {
          setStatus((previous) => previous && { ...previous, publishBlock: result.error || "This store cannot go public yet." });
        }
        throw new Error(result.error || "Could not save store access.");
      }

      onAccessUpdate({
        access_mode: nextMode,
        ...(nextMode === "password" ? { storefront_page: page } : {}),
      });
      setSelection(null);
      setHeadline(page.headline);
      setMessage(page.message);
      setPassword("");
      setVisible(false);
      setGeneratedPassword(result.generatedPassword ?? "");
      if (nextMode === "password" && (password || generate)) {
        setStatusRevision((revision) => revision + 1);
      }
      if (!result.generatedPassword) toast.success("Store access saved.");
    });
  }

  async function revealPassword() {
    if (generatedPassword) {
      setGeneratedPassword("");
      return;
    }

    await runChange(async () => {
      const response = await fetch(`${accessUrl}?reveal=1`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.password) throw new Error(result.error || "Could not view the store password.");
      setGeneratedPassword(result.password);
    });
  }

  async function copyPassword() {
    setError("");
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setGeneratedPassword("");
      toast.success("Password copied.");
    } catch {
      setError("Could not copy the password. Select it and copy it manually.");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((mode === "public" && canChangeMode) || (mode === "password" && canEditPassword)) void saveAccess(mode);
  }

  return (
    <Card id="store-access" className="scroll-mt-6">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Store access</CardTitle>
          <CardDescription>Choose who can visit your storefront.</CardDescription>
        </div>
        <Button variant="outline" asChild className="min-h-12 self-start">
          <a href={storefrontUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden="true" className="mr-2 h-4 w-4" />
            Preview store<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
      </CardHeader>
      <CardContent>
        <form className="min-w-0 space-y-4" onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={!canEditPassword || busy} className="grid min-w-0 gap-2 lg:grid-cols-3">
            <legend className="sr-only">Storefront visibility</legend>
            {visibilityOptions.map(({ value, label, description, icon: Icon }) => (
              <label key={value} className={cn(
                "flex min-h-12 min-w-0 items-start gap-3 rounded-lg border p-3 text-sm",
                "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                canChangeMode && !busy && "cursor-pointer hover:bg-muted/40",
                mode === value ? "border-foreground/50 bg-muted" : "border-border",
              )}>
                <input
                  type="radio"
                  name={`${id}-visibility`}
                  value={value}
                  checked={mode === value}
                  disabled={
                    value === "password"
                      ? !canEditPassword
                      : !canChangeMode || (value === "public" && savedMode === "password" && !canGoPublic)
                  }
                  onChange={() => selectMode(value)}
                  aria-labelledby={`${id}-${value}-label`}
                  aria-describedby={`${id}-${value}-description`}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-foreground"
                />
                <span className="min-w-0 space-y-1">
                  <span id={`${id}-${value}-label`} className="flex items-center gap-2 font-medium">
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {label}
                  </span>
                  <span id={`${id}-${value}-description`} className="block text-muted-foreground">{description}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {savedMode === "password" && !canGoPublic && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <p role="status">{publishBlock || "Checking if your store can go public…"}</p>
              {publishBlock && (
                <Button type="button" variant="outline" className="min-h-12" onClick={() => {
                  setStatusError("");
                  setStatusRevision((revision) => revision + 1);
                }}>Check again</Button>
              )}
            </div>
          )}

          {savedMode === "public" && mode === "password" && !canGoPublic && (
            <p className="text-sm text-muted-foreground" role="status">
              You can turn on password protection now. {lockWarning}
            </p>
          )}

          {(status?.canReveal || generatedPassword) && (
            <div className="space-y-2 rounded-md border border-border bg-muted p-3">
              {generatedPassword && (
                <>
                  <Label htmlFor={`${id}-generated`}>Generated password</Label>
                  <Input id={`${id}-generated`} value={generatedPassword} readOnly autoComplete="off"
                    className="min-h-12 bg-background font-mono" />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {status?.canReveal && (
                  <Button type="button" variant="outline" className="min-h-12" disabled={busy} onClick={() => void revealPassword()}>
                    {generatedPassword ? "Hide generated password" : "View generated password"}
                  </Button>
                )}
                {generatedPassword && <Button type="button" variant="outline" className="min-h-12" onClick={() => void copyPassword()}>Copy</Button>}
                {mode === "password" && canEditPassword && (
                  <Button type="button" variant="outline" className="min-h-12" disabled={busy} onClick={() => passwordInput.current?.focus()}>
                    Change password
                  </Button>
                )}
              </div>
            </div>
          )}

          {state === "trashed" && <p className="text-sm">Restore your store from the Danger Zone to change access.</p>}
          {state === "suspended_unpaid" && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">Your storefront is offline until your subscription payment is up to date.</p>
              <Button asChild variant="outline" className="min-h-12"><Link href="/dashboard/billing">Manage billing</Link></Button>
            </div>
          )}
          {state === "disabled" && !canReopen && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">PixeoCommerce support took your storefront offline.</p>
              <Button asChild variant="outline" className="min-h-12"><Link href="/dashboard/messages">Contact support</Link></Button>
            </div>
          )}
          {canReopen && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">Re-opening will restore {savedMode === "password" ? "password-protected" : "public"} access.</p>
              <Button type="button" variant="outline" className="min-h-12" disabled={busy} onClick={() => void runChange(onReopen)}>
                Re-open Store
              </Button>
            </div>
          )}

          {canEditPassword && mode === "password" && (
            <div className="min-w-0 space-y-4 rounded-lg border border-border p-3 sm:p-4">
              <div className="space-y-2">
                <Label htmlFor={`${id}-password`}>{savedMode === "password" ? "New password" : "Storefront password"}</Label>
                <Input
                  ref={passwordInput}
                  id={`${id}-password`}
                  type={visible ? "text" : "password"}
                  value={password}
                  autoComplete="new-password"
                  maxLength={128}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby={`${id}-password-help`}
                  className="min-h-12"
                  disabled={busy}
                />
                <p id={`${id}-password-help`} className="text-sm text-muted-foreground">
                  Use at least 10 characters. {status?.hasPassword ? "Leave blank to use the saved password." : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="min-h-12" disabled={busy} onClick={() => setVisible(!visible)}>
                    {visible ? <EyeOff aria-hidden="true" className="mr-2 h-4 w-4" /> : <Eye aria-hidden="true" className="mr-2 h-4 w-4" />}
                    {visible ? "Hide password" : "Show password"}
                  </Button>
                  <Button type="button" variant="outline" className="min-h-12" disabled={busy} onClick={() => void saveAccess("password", true)}>
                    Generate
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">Generate saves a new password immediately. Saving changes while protected signs out every storefront visitor.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor={`${id}-headline`}>Password page headline</Label>
                <Input id={`${id}-headline`} value={headline} maxLength={120} onChange={(event) => setHeadline(event.target.value)} className="min-h-12" disabled={busy} />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${id}-message`}>Password page message</Label>
                <Textarea id={`${id}-message`} value={message} maxLength={500} onChange={(event) => setMessage(event.target.value)} className="min-h-24" disabled={busy} />
              </div>
            </div>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {canChangeMode && mode === "offline" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" className="min-h-12" disabled={busy}>Take store offline</Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
                <AlertDialogHeader>
                  <AlertDialogTitle>Take your store offline?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Customers will immediately lose access to your storefront and checkout. You can re-open your store from Settings.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="min-h-12">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="min-h-12 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => void runChange(async () => {
                      await onOffline();
                      setSelection(null);
                    })}
                  >
                    Take store offline
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          <AlertDialog open={lockConfirmation !== null} onOpenChange={(open) => {
            if (!open) setLockConfirmation(null);
          }}>
            <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>Protect your store with a password?</AlertDialogTitle>
                <AlertDialogDescription>
                  Visitors will need a password. Going public again requires publishing eligibility. {lockWarning}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="min-h-12">Cancel</AlertDialogCancel>
                <AlertDialogAction className="min-h-12" onClick={() => {
                  if (lockConfirmation) void saveAccess("password", lockConfirmation.generate, true);
                }}>Protect with password</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {((canChangeMode && mode === "public") || (canEditPassword && mode === "password")) && (
            <Button type="submit" className="min-h-12" disabled={busy || (mode === "public" && !canGoPublic) || (
              mode === savedMode && (mode === "public" || (!password && !hasPasswordFieldsChanged))
            )}>
              {busy ? "Saving…" : mode === "public" && savedMode === "password" ? "Remove password" : "Save store access"}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
