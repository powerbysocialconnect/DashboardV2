"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
  Share2,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { signOutHere } from "@/lib/auth/signOutHere";
import { markLocalManualSignOut } from "@/lib/dev-login/clientSignOut";

const navGroups = [
  {
    group: "Operations",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      { href: "/admin/stores", label: "Sites", icon: Store },
      { href: "/admin/websites", label: "Hosting", icon: Globe },
      { href: "/admin/vision-forms", label: "Vision Forms", icon: FileText },
      { href: "/admin/templates", label: "Templates", icon: Palette },
    ],
  },
  {
    group: "Stores and stalls",
    items: [
      { href: "/admin/stalls", label: "Reports & Stalls", icon: Store },
      { href: "/admin/stalls/social-networks", label: "Social networks", icon: Share2 },
    ],
  },
  {
    group: "Accounts & Support",
    items: [
      { href: "/admin/messages", label: "Messages", icon: MessageSquare },
      { href: "/admin/billing", label: "Billing", icon: CreditCard },
    ],
  },
  {
    group: "System",
    items: [{ href: "/admin/provisioning", label: "Provisioning", icon: Cog }],
  },
];

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/admin" onClick={onClick} aria-label="PixeoCommerce Admin home" className="flex min-w-0 items-center gap-2.5 rounded-lg px-1">
      <Image src="/admin/PixeoLogo.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 object-contain" priority />
      <span className="truncate text-base font-extrabold tracking-tight text-white">PixeoCommerce</span>
    </Link>
  );
}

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
    await signOutHere(supabase);
    markLocalManualSignOut();
  }

  function requestSignOut(fromMobile: boolean) {
    if (fromMobile) {
      closeDrawer();
    }
    setSignOutOpen(true);
  }

  const renderContent = (mobile: boolean) => (
    <div className="flex min-h-full flex-col">
      <div className="mb-7 flex shrink-0 items-center justify-between gap-2">
        <Brand onClick={mobile ? closeDrawer : undefined} />
        {mobile && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={closeDrawer}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav aria-label="Admin navigation" className="flex flex-1 flex-col gap-6">
        {navGroups.map((g) => (
          <div key={g.group} className="space-y-1">
            <p className="admin-nav-group-label">{g.group}</p>
            {g.items.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/admin" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={mobile ? closeDrawer : undefined}
                  aria-current={isActive ? "page" : undefined}
                  className="admin-nav-link"
                >
                  <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="mt-6 space-y-1 border-t border-white/10 pt-4">
        <Link
          href="/dashboard"
          onClick={mobile ? closeDrawer : undefined}
          className="admin-nav-link"
        >
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          Merchant View
        </Link>
        <button
          type="button"
          onClick={() => requestSignOut(mobile)}
          className="admin-nav-link w-full text-[#ff8f86] hover:!text-[#ffb3ad]"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="admin-sidebar hidden lg:flex">
        {renderContent(false)}
      </aside>

      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#111113] px-4 text-white lg:hidden">
        <Brand />
        <button
          ref={triggerRef}
          type="button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => drawerRef.current?.showModal()}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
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
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(300px,calc(100%-32px))] max-w-none border-0 bg-[#111113] p-0 text-white backdrop:bg-black/40"
      >
        <div className="min-h-full px-3.5 py-5">{renderContent(true)}</div>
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
