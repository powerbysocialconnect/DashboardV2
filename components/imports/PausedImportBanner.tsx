"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ResumableImport {
  id: string;
  source: string;
  processed_items: number;
  total_items: number;
}

/**
 * Shows a "Continue your import" banner on Dashboard Home whenever a store
 * has a paused or interrupted import.
 */
export function PausedImportBanner({ storeId }: { storeId: string }) {
  const [resumable, setResumable] = useState<ResumableImport | null>(null);

  useEffect(() => {
    if (!storeId) return;
    let active = true;
    fetch(`/api/dashboard/stores/${encodeURIComponent(storeId)}/imports`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.resumable) {
          setResumable(data.resumable as ResumableImport);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storeId]);

  if (!resumable) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Upload className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">Continue your import</p>
          <p className="text-xs text-muted-foreground">
            {resumable.processed_items} of {resumable.total_items} products moved so far. Pick up right where you left off.
          </p>
        </div>
      </div>
      <Button asChild size="sm">
        <Link href={`/dashboard/import?resume=${encodeURIComponent(resumable.id)}`}>
          Continue import
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}
