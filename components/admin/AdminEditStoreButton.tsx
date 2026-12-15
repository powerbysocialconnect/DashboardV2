"use client";

import { useState } from "react";
import { Loader2, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startAdminEditMode } from "@/lib/dashboard/activeStore";

/**
 * Opens the normal owner dashboard for a client's store in admin editing mode.
 * The server checks the admin flag; this button only asks.
 */
export function AdminEditStoreButton({
  storeId,
  label = "Edit this store",
  size = "sm",
  variant = "default",
  className,
}: {
  storeId: string;
  label?: string;
  size?: "sm" | "default";
  variant?: "default" | "outline";
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        const error = await startAdminEditMode(storeId);
        if (error) {
          toast.error(error);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PencilLine className="mr-2 h-4 w-4" />}
      {label}
    </Button>
  );
}
