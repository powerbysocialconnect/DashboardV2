"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminStoreCommandPalette } from "@/components/admin/AdminStoreCommandPalette";
import { Search } from "lucide-react";
import "./admin.css";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [email, setEmail] = useState("");
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    async function checkAdmin() {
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

      setEmail(user.email ?? "");
      setAuthorized(true);
      setLoading(false);
    }

    checkAdmin();
  }, [supabase, router]);

  if (loading) {
    return (
      <div className="admin-theme flex min-h-dvh items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!authorized) return null;

  return (
    <div className="admin-theme admin-canvas">
      <div className="admin-frame flex-col lg:flex-row">
        <AdminSidebar />
        <AdminStoreCommandPalette />
        <main className="admin-main">
          <div className="admin-topbar">
            <button
              type="button"
              className="admin-search-btn"
              aria-label="Search stores (Ctrl K)"
              onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }))}
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Search...</span>
              <kbd className="hidden sm:inline">Ctrl K</kbd>
            </button>
            {email && (
              <div className="admin-account" title={email}>
                <span className="admin-avatar" aria-hidden="true">
                  {email.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden truncate md:inline">{email}</span>
              </div>
            )}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
