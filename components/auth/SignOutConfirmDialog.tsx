"use client";

import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { clearAuthNotice, setAuthNotice } from "@/lib/auth-notice";

interface SignOutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSignOut: () => Promise<void>;
  onSuccess?: () => void;
  message?: string;
}

export function SignOutConfirmDialog({
  open,
  onOpenChange,
  onSignOut,
  onSuccess,
  message = "You'll need to sign in again to manage your store.",
}: SignOutConfirmDialogProps) {
  const [signingOut, setSigningOut] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  async function confirmSignOut() {
    if (signingOut) return;

    setSigningOut(true);
    try {
      await onSignOut();
      setAuthNotice("signed_out");
      onOpenChange(false);
      onSuccess?.();
    } catch {
      clearAuthNotice();
      toast.error("Could not sign out. Please try again.");
      setSigningOut(false);
      requestAnimationFrame(() => cancelRef.current?.focus());
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!signingOut) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm grid-cols-1">
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out?</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel
            ref={cancelRef}
            disabled={signingOut}
            className="mt-0 h-12 w-full sm:w-auto"
          >
            Cancel
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={confirmSignOut}
            disabled={signingOut}
            className="h-12 w-full sm:w-auto"
          >
            {signingOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
