"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Store,
  FileText,
  Palette,
  CreditCard,
  Cog,
  LogOut,
  MessageSquare,
  Globe,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";

const navItems = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/stores", label: "Stores", icon: Store },
  { href: "/admin/websites", label: "Websites", icon: Globe },
  { href: "/admin/messages", label: "Messages", icon: MessageSquare },
  { href: "/admin/vision-forms", label: "Vision Forms", icon: FileText },
  { href: "/admin/templates", label: "Templates", icon: Palette },
  { href: "/admin/billing", label: "Billing", icon: CreditCard },
  { href: "/admin/provisioning", label: "Provisioning", icon: Cog },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [, setIsAdmin] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  useEffect(() => {
    async function checkAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      if (profile?.is_admin) {
        setIsAdmin(true);
      }
    }
    checkAdmin();
  }, [supabase]);

  const closeDrawer = () => {
    drawerRef.current?.close();
  };

  async function performSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  function requestSignOut(fromMobile: boolean) {
    if (fromMobile) {
      closeDrawer();
    }
    setSignOutOpen(true);
  }

  const renderContent = (mobile: boolean) => (
    <div className="flex min-h-full flex-col">
      <div className="flex h-16 shrink-0 items-center justify-between border-b px-6">
        <span className="text-lg font-bold text-sidebar-foreground">
          Pixeo Admin
        </span>
        {mobile && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={closeDrawer}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav aria-label="Admin navigation" className="flex-1 space-y-1 p-4">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={mobile ? closeDrawer : undefined}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-4 space-y-2">
        <Link
          href="/dashboard"
          onClick={mobile ? closeDrawer : undefined}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
        >
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          Merchant View
        </Link>
        <button
          type="button"
          onClick={() => requestSignOut(mobile)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r bg-sidebar lg:flex">
        {renderContent(false)}
      </aside>

      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b bg-sidebar px-4 lg:hidden">
        <span className="text-lg font-bold text-sidebar-foreground">
          Pixeo Admin
        </span>
        <button
          ref={triggerRef}
          type="button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => drawerRef.current?.showModal()}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-accent"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      <dialog
        ref={drawerRef}
        aria-label="Admin navigation"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
        onClose={() => triggerRef.current?.focus()}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(280px,calc(100%-32px))] max-w-none border-0 border-r bg-sidebar p-0 text-sidebar-foreground backdrop:bg-black/40"
      >
        <div className="min-h-full">{renderContent(true)}</div>
      </dialog>

      <SignOutConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        onSignOut={performSignOut}
        onSuccess={() => router.push("/login")}
      />
    </>
  );
}
