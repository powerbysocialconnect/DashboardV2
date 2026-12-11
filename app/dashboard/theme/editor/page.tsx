"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { ThemeEditor } from "@/components/theme-editor/ThemeEditor";

export default function MerchantThemeEditorPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string>("");

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: storeData } = await supabase
        .from("stores")
        .select("id, name")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (storeData) {
        setStoreId(storeData.id);
        setStoreName(storeData.name || "");
      }
      setLoading(false);
    }
    void init();
  }, [router]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!storeId) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/theme">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Theme &amp; Design
          </Link>
        </Button>
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No store found for your account yet.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ThemeEditor
      storeId={storeId}
      mode="merchant"
      layout="studio"
      storeName={storeName}
      configEndpoint={`/api/dashboard/stores/${storeId}/theme-config`}
      uploadEndpoint={`/api/dashboard/stores/${storeId}/theme-assets`}
      backHref="/dashboard/theme"
      backLabel="Back to Theme & Design"
      allowThemeSwitch={true}
    />
  );
}
