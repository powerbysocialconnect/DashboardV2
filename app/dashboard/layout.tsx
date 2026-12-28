"use client";

import { useEffect, useRef, useState } from "react";
import { getActiveStoreTarget, type ActiveStoreTarget } from "@/lib/dashboard/activeStore";
import { SiteSwitcher } from "@/components/dashboard/SiteSwitcher";
import type { DashboardSite } from "@/lib/dashboard/ownerSites";
import { AdminEditBanner, AdminEditNotice } from "@/components/dashboard/AdminEditBanner";
import {
  isAdminEditViewOnlyPath,
  isAdminEditOwnerOnlyPath,
  isAdminEditStallOwnerOnlyPath,
} from "@/lib/admin/editStore";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import DashboardShell, { isSiteModeHiddenDashboardPath } from "@/components/dashboard/dashboard-shell";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { SiteModeContext } from "@/components/dashboard/SiteModeContext";
import { isStarterSiteExpired } from "@/lib/stores/storeState";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StoreStatusBanner } from "@/components/dashboard/StoreStatusBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowRight, Store as StoreIcon } from "lucide-react";
import type { Store } from "@/types/database";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { getNoStoreState } from "@/lib/dashboard/no-store-state";
import { getPublicStoreUrl } from "@/lib/dashboard/storeUrl";
import { ENQUIRIES_CHANGED_EVENT, fetchUnreadEnquiryCount } from "@/lib/dashboard/contactEnquiriesClient";
import { ActiveStallContext } from "@/components/stalls/useActiveStall";
import type { StallItemRoom } from "@/lib/stalls/plans";
import { StallDashboardShell } from "@/components/stalls/StallDashboardShell";
import {
  CO_OWNER_BLOCKED_PATHS,
  isCoOwnerBlockedPath,
  isStallPath,
  stallDashboardRedirect,
  STALL_SETUP,
} from "@/lib/stalls/dashboardRoutes";
import Link from "next/link";
import { isStallStore, readStallUpgrade } from "@/lib/stalls/plans";
import { stallCurrencyOf } from "@/lib/stalls/currencies";
import { signOutHere } from "@/lib/auth/signOutHere";
import { markLocalManualSignOut } from "@/lib/dev-login/clientSignOut";
import { invalidateStallDataCache } from "@/lib/stalls/stallDataCache";
import { buildLoginRedirectSearch } from "@/lib/auth/callbackNext";
import { HomeScreenProvider } from "@/components/dashboard/home-screen/HomeScreenProvider";

// The stall screens a store that was a stall still needs, each linked from its store page.
const UPGRADED_STALL_LINKS: Record<string, { href: string; label: string } | undefined> = {
  "/dashboard/messages": { href: "/dashboard/stall/messages", label: "Buyer chats and offers" },
  "/dashboard/orders": { href: "/dashboard/stall/orders", label: "Orders from before your upgrade" },
  "/dashboard/discounts": { href: "/dashboard/stall/sales", label: "Sales from before your upgrade" },
  "/dashboard/settings": { href: "/dashboard/stall/co-owners", label: "Co-owners" },
};
// The held money of orders from before the upgrade, linked from those orders.
const UPGRADED_PAYOUTS = "/dashboard/stall/payouts";
const isUpgradedStallScreen = (pathname: string) =>
  pathname === UPGRADED_PAYOUTS ||
  Object.values(UPGRADED_STALL_LINKS).some((l) => l && (pathname === l.href || pathname.startsWith(`${l.href}/`)));

function DashboardLayoutBody({
  children,
}: {
  children: React.ReactNode;
}) {
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  // Effective plan (admin override first); undefined until known, "" for no plan.
  const [effectivePlan, setEffectivePlan] = useState<string>();
  const [isAdmin, setIsAdmin] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [noStore, setNoStore] = useState(false);
  const [hasVisionForm, setHasVisionForm] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  // Unread website contact enquiries; added to the Messages badge in the menu.
  const [unreadEnquiries, setUnreadEnquiries] = useState(0);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  // True while a platform admin edits a client's store ("Edit this store" in /admin).
  const [adminEditing, setAdminEditing] = useState(false);
  // True when the signed-in person co-owns this stall. Their frame is loaded through the API, not the database.
  const [coOwner, setCoOwner] = useState(false);
  // Active setup request styling permission while admin-editing a stall ("items" locks styling).
  const [adminStallStylingLocked, setAdminStallStylingLocked] = useState(false);
  // The owner's own sites, for the switcher. Empty while an admin edits a client's store.
  const [sites, setSites] = useState<DashboardSite[]>([]);
  // The server could not say which store to open, so no screen is shown (a save could hit the wrong store).
  const [storeCheckFailed, setStoreCheckFailed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const isMessagesPage =
    pathname === "/dashboard/messages" || Boolean(pathname?.startsWith("/dashboard/stall/messages"));
  const isThemeEditorPage = pathname === "/dashboard/theme/editor";
  const storeIdForAlerts = store?.id;
  // Unread buyer chats of a stall, added to its Messages tab.
  const [unreadStallChats, setUnreadStallChats] = useState(0);
  const stallIdForAlerts = store && (isStallStore(store) || readStallUpgrade(store)) ? store.id : undefined;

  useEffect(() => {
    if (!stallIdForAlerts || !adminEditing) {
      setAdminStallStylingLocked(false);
      return;
    }
    let cancelled = false;
    fetch(`/api/dashboard/stores/${stallIdForAlerts}/stall-setup-service`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.request) return;
        const locked =
          json.request.active === true &&
          !json.request.isFounderOverride &&
          json.request.package !== "styled";
        setAdminStallStylingLocked(locked);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [stallIdForAlerts, adminEditing]);

  useEffect(() => {
    if (!stallIdForAlerts || adminEditing) return;
    let cancelled = false;
    // Opening a chat marks it read, so give that a moment before counting.
    const timer = window.setTimeout(() => {
      fetch(`/api/dashboard/stores/${stallIdForAlerts}/stall-messages?count=1`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (!cancelled && json) setUnreadStallChats(Number(json.count) || 0);
        })
        .catch(() => {});
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [stallIdForAlerts, pathname, adminEditing]);

  useEffect(() => {
    if (!storeIdForAlerts) return;
    let cancelled = false;
    const refresh = () => {
      fetchUnreadEnquiryCount(storeIdForAlerts).then((n) => {
        if (!cancelled) setUnreadEnquiries(n);
      });
    };
    refresh();
    window.addEventListener(ENQUIRIES_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ENQUIRIES_CHANGED_EVENT, refresh);
    };
  }, [storeIdForAlerts, pathname]);
  const supabase = createClient();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    let cancelled = false;

    async function loadStore() {
      // Run session check and server active-store check together instead of sequentially.
      const userPromise = supabase.auth.getUser();
      const targetPromise = getActiveStoreTarget().catch(() => null as ActiveStoreTarget | null);
      const [userRes, resolvedTarget] = await Promise.all([userPromise, targetPromise]);
      if (cancelled) return;

      const user = userRes.data.user;
      if (!user) {
        const search =
          typeof window !== "undefined"
            ? buildLoginRedirectSearch(window.location.pathname, window.location.search)
            : "";
        router.push(`/login${search}`);
        return;
      }

      if (!resolvedTarget) {
        setStoreCheckFailed(true);
        setLoading(false);
        return;
      }
      const target = resolvedTarget;
      setStoreCheckFailed(false);

      // The server decides the role in active-store. Only call stall-shell when the user is a co-owner
      // (or fail-safe if role is absent), avoiding a wasted 403 request for every owner load.
      const shouldCheckStallShell =
        target.mode === "owner" && Boolean(target.storeId) && target.role !== "owner";
      const storeFilter: [string, string] = target.storeId
        ? ["id", target.storeId]
        : ["owner_id", user.id];

      const [storesRes, profileRes, visionFormsRes, shell, entitlementsPlan] = await Promise.all([
        target.mode === "owner" && target.role === "co_owner"
          ? Promise.resolve({ data: null as unknown[] | null })
          : supabase
              .from("stores")
              .select("*")
              .eq(storeFilter[0], storeFilter[1])
              .order("created_at", { ascending: false })
              .limit(1),
        supabase
          .from("profiles")
          .select("is_admin, full_name")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("vision_forms")
          .select("id")
          .eq("user_id", user.id)
          .limit(1),
        shouldCheckStallShell
          ? fetch(`/api/dashboard/stores/${target.storeId}/stall-shell`, { cache: "no-store" })
              .then((res) => (res.ok ? res.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        target.storeId
          ? fetch(`/api/dashboard/stores/${target.storeId}/entitlements`)
              .then((res) => (res.ok ? res.json() : null))
              .then((json) => (json?.planSlug as string | undefined) ?? undefined)
              .catch(() => undefined)
          : Promise.resolve(undefined),
      ]);
      if (cancelled) return;

      const profile = profileRes.data;
      const visionForms = visionFormsRes.data;
      if (profile?.is_admin) {
        setIsAdmin(true);
      }
      setOwnerName(((profile as { full_name?: string | null } | null)?.full_name ?? "").trim());
      setAdminEditing(target.mode === "admin");
      setSites(target.mode === "owner" ? target.sites ?? [] : []);

      let shellStores = storesRes.data as unknown[] | null;
      let isCoOwnerHere = false;
      if (shell?.store && shell.role === "co_owner") {
        shellStores = [shell.store];
        isCoOwnerHere = true;
      }
      setCoOwner(isCoOwnerHere);

      if (!shellStores || shellStores.length === 0) {
        // Someone who made an account to buy is not a seller without a stall: send them to their buying.
        if (!isStallPath(pathnameRef.current)) {
          const me = await fetch("/api/stalls/buyer/me", { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null);
          if (cancelled) return;
          if (me?.buyerOnly) {
            window.location.replace("/buying");
            return;
          }
        }
        setHasVisionForm(Boolean(visionForms?.length));
        setNoStore(true);
        setLoading(false);
        return;
      }

      if (entitlementsPlan !== undefined) {
        setEffectivePlan(entitlementsPlan);
      } else if (!target.storeId) {
        const fallbackId = (shellStores[0] as { id: string }).id;
        try {
          const res = await fetch(`/api/dashboard/stores/${fallbackId}/entitlements`);
          if (!cancelled && res.ok) setEffectivePlan((await res.json()).planSlug);
        } catch {
          // Falls back to the store's own plan below.
        }
      }

      if (!cancelled) {
        setNoStore(false);
        setStore(shellStores[0] as Store);
        setLoading(false);
      }
    }

    void loadStore();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void loadStore();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [supabase, router]);

  // Without a plan (it ended, not paid yet) a website is still a website: then its saved kind decides.
  const siteMode = isSiteModeStore(store, { planName: effectivePlan || undefined });
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  useEffect(() => setCurrentHost(window.location.host), []);
  const storeUrl = store ? getPublicStoreUrl(store, currentHost) : undefined;
  const isHiddenSiteRoute = siteMode && isSiteModeHiddenDashboardPath(pathname);

  useEffect(() => {
    // The messages page mounts the thread itself; the layout's floating
    // widget would open a second realtime channel for the same store.
    if (isMessagesPage) setUnreadMessages(0);
  }, [isMessagesPage]);

  useEffect(() => {
    if (isHiddenSiteRoute) {
      router.replace("/dashboard");
    }
  }, [isHiddenSiteRoute, router]);

  // A stall has its own screens; stores and websites keep the ones below.
  const isStall = isStallStore(store);
  const stallRedirect =
    store && isStall && coOwner && isCoOwnerBlockedPath(pathname)
      ? "/dashboard/stall"
      : store || noStore
        ? stallDashboardRedirect(pathname, noStore ? "none" : isStall ? "stall" : "other")
        : null;
  useEffect(() => {
    if (stallRedirect) router.replace(stallRedirect);
  }, [stallRedirect, router]);

  async function handleSignOut() {
    await signOutHere(supabase);
    invalidateStallDataCache();
    markLocalManualSignOut();
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAFAFA]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#141312] border-t-transparent" />
      </div>
    );
  }

  if (storeCheckFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-6">
        <Card className="w-full max-w-md border-[#E5E0DA] text-center">
          <CardHeader>
            <CardTitle className="text-2xl text-[#141312]">We could not open your dashboard</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p role="alert" className="text-sm text-[#6B625D]">
              We could not check which store or website to show, so nothing was opened or changed. Check your connection and try again.
            </p>
            <Button className="min-h-11 w-full bg-[#141312] hover:bg-[#332E2A]" onClick={() => window.location.reload()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (stallRedirect) return null;

  if (pathname === STALL_SETUP && !adminEditing) {
    return (
      <StallDashboardShell
        bare
        pathname={pathname}
        homeHref={noStore || isStall ? undefined : "/dashboard"}
        siteSwitcher={store && sites.length > 1 ? <SiteSwitcher sites={sites} activeId={store.id} /> : undefined}
        onSignOut={handleSignOut}
      >
        {children}
      </StallDashboardShell>
    );
  }

  if (noStore) {
    const noStoreState = getNoStoreState(hasVisionForm);
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] p-6">
        <Card className="max-w-md w-full text-center shadow-lg border-[#E5E0DA]">
          <CardHeader className="space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-[#F5F3F1] flex items-center justify-center">
              <StoreIcon className="w-6 h-6 text-[#141312]" />
            </div>
            <CardTitle className="text-2xl text-[#141312]">{noStoreState.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[#6B625D]">
              {noStoreState.body}
            </p>
            <div className="flex flex-col gap-2">
              <Button asChild className="w-full bg-[#141312] hover:bg-[#332E2A]">
                <a href={noStoreState.primaryHref}>
                  {noStoreState.primaryLabel}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button asChild variant="outline" className="w-full border-[#E5E0DA]">
                <a href="https://www.pixeocommerce.com/pricing">View Store Plans</a>
              </Button>
              <Button asChild variant="outline" className="w-full border-[#E5E0DA]">
                <a href={STALL_SETUP}>Set up a free stall</a>
              </Button>
              <Button
                variant="ghost"
                className="w-full text-[#6B625D]"
                onClick={() => setConfirmSignOut(true)}
              >
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
        <SignOutConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          onSignOut={handleSignOut}
          onSuccess={() => router.push("/login")}
        />
      </div>
    );
  }

  if (store && isStall) {
    const isStallStylingPath =
      pathname === "/dashboard/stall/theme" ||
      pathname.startsWith("/dashboard/stall/theme/") ||
      pathname === "/dashboard/theme" ||
      pathname.startsWith("/dashboard/theme/") ||
      pathname === "/dashboard/stall/social-icons" ||
      pathname.startsWith("/dashboard/stall/social-icons/");
    // After an upgrade the look belongs to the store, so its co-owners cannot change it here.
    const isUpgradedCoOwner = coOwner && Boolean((store as { stall_upgrade?: unknown }).stall_upgrade);
    const isThemePath = isStallStylingPath && !pathname.startsWith("/dashboard/stall/social-icons");
    const stallHiddenHrefs = adminEditing
      ? [
          "/dashboard/stall/messages",
          "/dashboard/stall/domain",
          "/dashboard/stall/payouts",
          "/dashboard/stall/plan",
          ...(adminStallStylingLocked ? ["/dashboard/stall/theme", "/dashboard/stall/social-icons"] : []),
        ]
      : coOwner
        ? [...CO_OWNER_BLOCKED_PATHS, ...(isUpgradedCoOwner ? ["/dashboard/stall/theme"] : [])]
        : undefined;

    return (
      <StallDashboardShell
        pathname={pathname}
        stallUrl={storeUrl}
        isAdmin={isAdmin}
        ownerName={ownerName}
        coOwner={coOwner}
        upgraded={Boolean((store as { stall_upgrade?: unknown }).stall_upgrade)}
        unreadMessages={unreadMessages + unreadStallChats}
        topBanner={adminEditing ? <AdminEditBanner storeName={store.name ?? ""} entityLabel="stall" /> : undefined}
        siteSwitcher={sites.length > 1 ? <SiteSwitcher sites={sites} activeId={store.id} /> : undefined}
        hiddenHrefs={stallHiddenHrefs}
        onSignOut={handleSignOut}
      >
        <ActiveStallContext.Provider
          value={{
            id: store.id,
            name: store.name ?? ((store as { stall_upgrade?: unknown }).stall_upgrade ? "My store" : "My stall"),
            planName: store.current_plan_name ?? null,
            planSource: (store as { plan_source?: string | null }).plan_source ?? null,
            giftedUntil: (store as { gifted_until?: string | null }).gifted_until ?? null,
            unlimitedItems:
              (store as { unlimited_items?: boolean | null }).unlimited_items === true ||
              (store as { item_room?: StallItemRoom }).item_room?.maxItems === null,
            itemRoom: (store as { item_room?: StallItemRoom }).item_room,
            buyerProtection: (store as { buyer_protection_enabled?: boolean | null }).buyer_protection_enabled !== false,
            currency: stallCurrencyOf(store as { country?: string | null; stall_shipping_config?: unknown }).currency,
            url: storeUrl,
            adminEditing,
            coOwner,
            upgraded: Boolean((store as { stall_upgrade?: unknown }).stall_upgrade),
          }}
        >
          {coOwner ? null : (
          <StoreStatusBanner
            store={store}
            onStoreUpdated={(patch) => setStore((prev) => (prev ? { ...prev, ...patch } : prev))}
          />
          )}
          {adminEditing && isAdminEditViewOnlyPath(pathname) ? (
            <AdminEditNotice
              title="Orders are view only for admins"
              body="You can read every order here. Only the stall owner can ship, cancel, or refund an order."
            />
          ) : null}
          {adminEditing && isMessagesPage ? (
            <AdminEditNotice
              title="Buyer messages stay private to the stall owner"
              body="Admins cannot view or reply to buyer chats during stall setup."
              href="/dashboard/stall"
              linkLabel="Back to stall overview"
            />
          ) : adminEditing && adminStallStylingLocked && isStallStylingPath ? (
            <AdminEditNotice
              title="Theme and styling are locked on the Stall setup package"
              body="This booking includes adding up to 20 items with photos and descriptions. The stall's theme, colours, fonts, banner, buttons, and section styling stay untouched."
              href="/dashboard/stall"
              linkLabel="Back to stall overview"
            />
          ) : adminEditing && isAdminEditStallOwnerOnlyPath(pathname) ? (
            <AdminEditNotice
              title="Payouts, domains, and plan billing stay with the stall owner"
              body="Admins cannot view or change payouts, bank details, custom domains, or plan billing for a stall."
              href="/dashboard/stall"
              linkLabel="Back to stall overview"
            />
          ) : isUpgradedCoOwner && isThemePath ? (
            <AdminEditNotice
              title="The store owner can change the theme"
              body="Ask them if you would like the store to look different."
              href="/dashboard/stall"
              linkLabel="Back to overview"
            />
          ) : (
            stallRedirect ? null : children
          )}
          {isMessagesPage || isThemeEditorPage || adminEditing ? null : (
            <div className="pc-sd-desktop-chat">
              <ProjectChatWidget storeId={store.id} onUnreadChange={setUnreadMessages} />
            </div>
          )}
        </ActiveStallContext.Provider>
      </StallDashboardShell>
    );
  }

  return (
    <DashboardShell
      storeName={store?.name}
      isAdmin={isAdmin}
      isSiteMode={siteMode}
      unreadMessagesCount={unreadMessages + unreadEnquiries}
      storeUrl={storeUrl}
      onSignOut={handleSignOut}
      topBanner={adminEditing ? <AdminEditBanner storeName={store?.name ?? ""} /> : undefined}
      siteSwitcher={store && sites.length > 1 ? <SiteSwitcher sites={sites} activeId={store.id} /> : undefined}
      hiddenHrefs={adminEditing ? ["/dashboard/billing", "/dashboard/settings#payments"] : undefined}
    >
      <SiteModeContext.Provider value={siteMode}>
        <StoreStatusBanner
          store={store}
          onStoreUpdated={(patch) =>
            setStore((prev) => (prev ? { ...prev, ...patch } : prev))
          }
        />
      </SiteModeContext.Provider>
      {adminEditing && isAdminEditViewOnlyPath(pathname) && (
        <AdminEditNotice
          title="Orders are view only for admins"
          body="You can read every order here. Only the store owner can ship, cancel or refund one, because that emails the buyer or moves their money."
        />
      )}
      {!adminEditing && store && isStarterSiteExpired(store as any) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>Your trial site has ended. Choose Basic Site to put it back online.</span>
          <a
            href="/dashboard/billing"
            className="inline-flex items-center rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Choose Basic Site
          </a>
        </div>
      )}
      <SiteModeContext.Provider value={siteMode}>
        {UPGRADED_STALL_LINKS[pathname] && readStallUpgrade(store) && !adminEditing &&
        // Only a Pro stall ever ran stall sales, and a Basic one had no co-owners: others would land on an upsell.
        (pathname !== "/dashboard/discounts" || readStallUpgrade(store)!.plan === "stall-pro") &&
        (pathname !== "/dashboard/settings" || readStallUpgrade(store)!.plan !== "stall-basic") ? (
          <Link
            href={UPGRADED_STALL_LINKS[pathname].href}
            className="mb-4 flex min-h-11 items-center justify-between rounded-lg border border-[#E5E0DA] bg-white px-4 py-3 text-sm font-medium text-[#141312] hover:bg-[#F5F3F1]"
          >
            <span>
              {UPGRADED_STALL_LINKS[pathname].label}
              {pathname === "/dashboard/messages" && unreadStallChats > 0 ? ` (${unreadStallChats} unread)` : ""}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : null}
        {isHiddenSiteRoute ? null : store && !adminEditing && isUpgradedStallScreen(pathname) && readStallUpgrade(store) ? (
          <ActiveStallContext.Provider
            value={{ id: store.id, name: store.name ?? "", planName: readStallUpgrade(store)!.plan, url: storeUrl, coOwner, upgraded: true, buyerProtection: (store as { buyer_protection_enabled?: boolean | null }).buyer_protection_enabled !== false }}
          >
            {/* The stall screens' own colours and controls live under .pc-owner. */}
            <div className="pc-owner" style={{ background: "transparent" }}>{children}</div>
          </ActiveStallContext.Provider>
        ) : isStallPath(pathname) ? (
          <AdminEditNotice
            title="This page is for stalls"
            body="You are working on a store or website now. Switch to your stall in the menu, or set up a free one."
            href={STALL_SETUP}
            linkLabel="Set up a free stall"
          />
        ) : adminEditing && isMessagesPage ? (
          <AdminEditNotice
            title="Reply to this client from the admin side"
            body="Messages with the client live on the store's admin page, so your replies come from the team."
            href={store ? `/admin/stores/${store.id}?tab=messages` : "/admin/stores"}
            linkLabel="Open messages"
          />
        ) : adminEditing && isAdminEditOwnerOnlyPath(pathname) ? (
          <AdminEditNotice
            title="Plan and billing stay with the owner"
            body="Admins cannot change this store's plan or payments from here. Use the store's admin page to see its plan."
            href={store ? `/admin/stores/${store.id}` : "/admin/stores"}
            linkLabel="Open the store's admin page"
          />
        ) : (
          children
        )}
      </SiteModeContext.Provider>
      {isMessagesPage || isThemeEditorPage || adminEditing ? null : (
        <SiteModeContext.Provider value={siteMode}>
          <ProjectChatWidget
            storeId={store?.id}
            onUnreadChange={setUnreadMessages}
          />
        </SiteModeContext.Provider>
      )}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <HomeScreenProvider>
      <DashboardLayoutBody>{children}</DashboardLayoutBody>
    </HomeScreenProvider>
  );
}
