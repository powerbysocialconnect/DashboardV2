"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { StoreImportWizard } from "@/components/imports/StoreImportWizard";

export default function DashboardImportPage() {
  const searchParams = useSearchParams();
  const resumeId = searchParams.get("resume");
  const [storeId, setStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      const { data: stores } = await supabase
        .from("stores")
        .select("id")
        .eq("owner_id", user.id)
        .neq("public_status", "trashed")
        .order("created_at", { ascending: false })
        .limit(1);
      setStoreId(stores?.[0]?.id ?? null);
      setLoading(false);
    }
    void load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!storeId) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center text-sm text-muted-foreground">
        Select or create a store first to import products.
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6">
      <StoreImportWizard storeId={storeId} resumeImportId={resumeId} />
    </div>
  );
}
