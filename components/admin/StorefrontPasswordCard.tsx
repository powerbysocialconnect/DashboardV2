"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { AdminPasswordAction } from "@/lib/storefront/adminAccessHandler";

interface PasswordStatus {
  mode: "public" | "password";
  hasPassword: boolean;
  version: number;
  blocked: boolean;
  passwordSetAt: string | null;
}

type Operation = { action: AdminPasswordAction; lock?: boolean; password?: string };

export function StorefrontPasswordCard({ storeId, subdomain, onChanged }: {
  storeId: string;
  subdomain: string;
  onChanged?: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [status, setStatus] = useState<PasswordStatus>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [lockOnSave, setLockOnSave] = useState(false);
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [generated, setGenerated] = useState("");
  const [pending, setPending] = useState<Operation | null>(null);
  const url = `/api/admin/stores/${storeId}/storefront-password`;

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(url, { cache: "no-store", signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load storefront password settings.");
      if (!signal?.aborted) {
        setStatus(data);
        setError("");
        setRequiresPassword(false);
        return true;
      }
    } catch (err) {
      if (!signal?.aborted) {
        setStatus(undefined);
        setError(err instanceof Error ? err.message : "Could not load storefront password settings.");
      }
    }
    return false;
  }, [url]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function change(operation: Operation) {
    if (!status || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setGenerated("");
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...operation, version: status.version }),
      });
      const data = await response.json();
      if (response.status === 409 && data.code === "stale") {
        if (await load()) toast.info("Changed elsewhere, refreshed.");
        return;
      }
      if (response.status === 409 && data.code === "no_password") {
        setRequiresPassword(true);
        return;
      }
      if (!response.ok) {
        if (response.status >= 500 || response.status === 409) await load();
        throw new Error(data.error || "Could not change the storefront password.");
      }
      setStatus({
        mode: data.mode,
        version: data.version,
        passwordSetAt: data.passwordSetAt,
        hasPassword: data.hasPassword,
        blocked: data.blocked,
      });
      setPassword("");
      setLockOnSave(false);
      setRequiresPassword(false);
      setGenerated(data.generatedPassword ?? "");
      onChanged?.();
      toast.success("Storefront access updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the storefront password.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function requestChange(operation: Operation) {
    if (operation.action === "delete" || (
      status?.hasPassword && (operation.action === "set" || operation.action === "generate")
    )) {
      setPending(operation);
    } else {
      void change(operation);
    }
  }

  async function copyGenerated() {
    try {
      await navigator.clipboard.writeText(generated);
      setGenerated("");
      toast.success("Password copied.");
    } catch {
      setError("Could not copy the password. You can select it and copy it manually.");
    }
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-lg">Storefront password</CardTitle>
        <CardDescription className="break-words">{subdomain}.pixeocommerce.com</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!status ? (
          error ? <Button variant="outline" onClick={() => void load()}>Retry</Button> : <p role="status">Loading storefront access…</p>
        ) : (
          <>
            <div className="space-y-1 text-sm">
              <p className="font-medium">{status.mode === "password" ? "Locked: visitors need a password" : "Public"}</p>
              <p className="text-muted-foreground">{status.hasPassword ? "Password saved" : "No password saved"}</p>
              {status.passwordSetAt && (
                <p className="text-muted-foreground">Last set {new Date(status.passwordSetAt).toLocaleString("en-GB")}</p>
              )}
              {status.blocked && <p>Store is blocked. Visitors can’t see it regardless of this setting.</p>}
            </div>

            <Button variant="outline" disabled={busy} onClick={() => void change({ action: status.mode === "password" ? "unlock" : "lock" })}>
              {status.mode === "password" ? "Unlock store" : "Lock store"}
            </Button>

            {requiresPassword && (
              <div className="space-y-2 rounded-md border p-3">
                <p role="status" className="text-sm">Save a password before locking the store.</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={busy} onClick={() => requestChange({ action: "generate", lock: true })}>
                    Generate and lock
                  </Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => {
                    setLockOnSave(true);
                    input.current?.focus();
                  }}>Set and lock</Button>
                </div>
              </div>
            )}

            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              requestChange({ action: "set", password, lock: lockOnSave });
            }}>
              <div className="space-y-2">
                <Label htmlFor={`${id}-password`}>New password</Label>
                <Input ref={input} id={`${id}-password`} type="password" autoComplete="new-password"
                  minLength={10} maxLength={128} required value={password} disabled={busy}
                  onChange={(event) => setPassword(event.target.value)} />
              </div>
              <label className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" checked={lockOnSave} disabled={busy}
                  onChange={(event) => setLockOnSave(event.target.checked)} />
                Also lock the store
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy}>Set password</Button>
                <Button type="button" variant="outline" disabled={busy}
                  onClick={() => requestChange({ action: "generate", lock: lockOnSave })}>Generate new password</Button>
              </div>
            </form>

            {generated && (
              <div className="space-y-2 rounded-md border p-3">
                <Label htmlFor={`${id}-generated`}>Generated password</Label>
                <Input id={`${id}-generated`} readOnly value={generated} autoComplete="off" />
                <p className="text-sm text-muted-foreground">Copy it now. It won’t be shown again here.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" type="button" onClick={() => void copyGenerated()}>Copy</Button>
                  <Button variant="ghost" type="button" onClick={() => setGenerated("")}>Hide</Button>
                </div>
              </div>
            )}

            <Button type="button" variant="destructive" disabled={busy || !status.hasPassword || status.mode !== "public"}
              onClick={() => requestChange({ action: "delete" })}>Delete saved password</Button>
            {status.mode === "password" && status.hasPassword && (
              <p className="text-xs text-muted-foreground">Unlock the store before deleting the saved password.</p>
            )}
          </>
        )}
        <AlertDialog open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }}>
          <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>{pending?.action === "delete" ? "Delete the saved password?" : "Replace the saved password?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {pending?.action === "delete"
                  ? "The owner will need a new password to lock the store again."
                  : "Visitors who already unlocked the store will need the new password."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (pending) void change(pending); }}>
                {pending?.action === "delete" ? "Delete password" : "Replace password"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
