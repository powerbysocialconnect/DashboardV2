"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeEditor } from "@/components/theme-editor/ThemeEditor";

export default function AdminThemeEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const storeId = params.id;

  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    async function verifyAdmin() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();
      if (!profile?.is_admin) {
        router.push("/dashboard");
        return;
      }

      setAuthorized(true);
    }
    void verifyAdmin();
  }, [router]);

  if (!authorized) {
    return (
      <div className="p-8 space-y-6 max-w-5xl mx-auto">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <ThemeEditor
      storeId={storeId}
      mode="admin"
      configEndpoint={`/api/admin/stores/${storeId}/theme-config`}
      uploadEndpoint={`/api/admin/stores/${storeId}/theme-assets`}
      backHref={`/admin/stores/${storeId}`}
      backLabel="Back to store"
      allowThemeSwitch={true}
    />
  );
}
