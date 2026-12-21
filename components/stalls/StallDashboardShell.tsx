"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { DashIcon, type StallDashIconName } from "@/components/stalls/StallIcon";
import { StallSheet } from "@/components/stalls/StallSheet";
import "./stall-dashboard.css";

const NAV_ITEMS: Array<{ label: string; href: string; icon: StallDashIconName }> = [
  { label: "Overview", href: "/dashboard/stall", icon: "overview" },
  { label: "Items", href: "/dashboard/stall/items", icon: "items" },
  { label: "Orders", href: "/dashboard/stall/orders", icon: "orders" },
  { label: "Messages", href: "/dashboard/stall/messages", icon: "messages" },
  { label: "Payouts", href: "/dashboard/stall/payouts", icon: "payouts" },
  { label: "Shipping", href: "/dashboard/stall/shipping", icon: "orders" },
  { label: "Discount codes", href: "/dashboard/stall/discounts", icon: "plan" },
  { label: "Stall sale", href: "/dashboard/stall/sales", icon: "plan" },
  { label: "Co-owners", href: "/dashboard/stall/co-owners", icon: "team" },
  { label: "Theme", href: "/dashboard/stall/theme", icon: "theme" },
  { label: "Social icons", href: "/dashboard/stall/social-icons", icon: "share" },
  { label: "Settings", href: "/dashboard/stall/settings", icon: "settings" },
  { label: "Custom stall", href: "/dashboard/stall/custom-request", icon: "theme" },
  { label: "Buying", href: "/buying", icon: "orders" },
];

const MORE_ITEMS: Array<{ label: string; href: string; icon: StallDashIconName }> = [
  { label: "Orders", href: "/dashboard/stall/orders", icon: "orders" },
  { label: "Shipping", href: "/dashboard/stall/shipping", icon: "orders" },
  { label: "Discount codes", href: "/dashboard/stall/discounts", icon: "plan" },
  { label: "Stall sale", href: "/dashboard/stall/sales", icon: "plan" },
  { label: "Co-owners", href: "/dashboard/stall/co-owners", icon: "team" },
  { label: "Theme", href: "/dashboard/stall/theme", icon: "theme" },
  { label: "Social icons", href: "/dashboard/stall/social-icons", icon: "share" },
  { label: "Own domain", href: "/dashboard/stall/domain", icon: "globe" },
  { label: "Plan", href: "/dashboard/stall/plan", icon: "plan" },
  { label: "Payouts", href: "/dashboard/stall/payouts", icon: "payouts" },
  { label: "Settings", href: "/dashboard/stall/settings", icon: "settings" },
  { label: "Custom stall", href: "/dashboard/stall/custom-request", icon: "theme" },
  { label: "Buying", href: "/buying", icon: "orders" },
];

function isSelected(href: string, pathname: string) {
  if (href === "/dashboard/stall") return pathname === href;
  if (href === "/dashboard/stall/theme" && pathname.startsWith("/dashboard/theme")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Frame for every stall screen: a sidebar on computers, bottom nav + More sheet on phones. */
export function StallDashboardShell({
  pathname,
  homeHref = "/dashboard/stall",
  stallUrl,
  isAdmin = false,
  unreadMessages = 0,
  topBanner,
  siteSwitcher,
  hiddenHrefs,
  bare = false,
  onSignOut,
  children,
}: {
  pathname: string;
  homeHref?: string;
  stallUrl?: string;
  isAdmin?: boolean;
  unreadMessages?: number;
  topBanner?: ReactNode;
  siteSwitcher?: ReactNode;
  hiddenHrefs?: string[];
  /** Setup has no stall yet, so its menu only has "Sign out". */
  bare?: boolean;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const hiddenSet = new Set(hiddenHrefs ?? []);
  const visibleNavItems = bare ? [] : NAV_ITEMS.filter((it) => !hiddenSet.has(it.href));
  const visibleMoreItems = bare ? [] : MORE_ITEMS.filter((it) => !hiddenSet.has(it.href));

  const renderNav = (items: Array<{ label: string; href: string; icon: StallDashIconName }>) => (
    <>
      {siteSwitcher ? <div className="pc-sd-switcher">{siteSwitcher}</div> : null}
      <nav className="pc-sd-nav" aria-label="Stall dashboard">
        {items.map((item) => {
          const selected = isSelected(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={selected ? "page" : undefined}
              className={`pc-sd-nav-link${selected ? " is-selected" : ""}`}
              onClick={closeMenu}
            >
              <DashIcon name={item.icon} />
              <span>{item.label}</span>
              {item.icon === "messages" && unreadMessages > 0 ? (
                <span className="pc-sd-count" aria-label={`${unreadMessages} unread`}>
                  {unreadMessages}
                </span>
              ) : null}
            </Link>
          );
        })}
        {isAdmin ? (
          <Link href="/admin" className="pc-sd-nav-link" onClick={closeMenu}>
            <DashIcon name="lock" />
            <span>Admin dashboard</span>
          </Link>
        ) : null}
        <button
          type="button"
          className="pc-sd-nav-link"
          onClick={() => {
            closeMenu();
            setConfirmSignOut(true);
          }}
        >
          <DashIcon name="logout" />
          <span>Sign out</span>
        </button>
      </nav>
    </>
  );

  const isHomeActive = pathname === "/dashboard/stall";
  const isAddActive = pathname === "/dashboard/stall/items/new" || pathname.startsWith("/dashboard/stall/items/new/");
  const isItemsActive =
    pathname === "/dashboard/stall/items" ||
    (pathname.startsWith("/dashboard/stall/items/") && !isAddActive);
  const isMessagesActive = isSelected("/dashboard/stall/messages", pathname);
  const isMoreActive = menuOpen || MORE_ITEMS.some((item) => isSelected(item.href, pathname));

  const brand = (
    <Link href={homeHref} className="pc-sd-brand">
      PixeoCommerce<b>.</b>
    </Link>
  );

  return (
    <div className={`pc-sd-wrap${bare ? " is-bare" : ""}`}>
      <aside className="pc-sd-sidebar">
        {brand}
        {renderNav(visibleNavItems)}
      </aside>
      <div className="pc-sd-page">
        {topBanner}
        <header className="pc-sd-bar">
          <span className="pc-sd-mobile-only">{brand}</span>
          <span className="pc-sd-bar-end">
            {stallUrl ? (
              <a href={stallUrl} target="_blank" rel="noopener noreferrer" className="pc-sd-btn pc-sd-view">
                <DashIcon name="external" />
                <span>View stall</span>
              </a>
            ) : null}
            {bare ? (
              <button
                type="button"
                className="pc-sd-icon-btn pc-sd-mobile-only"
                aria-label="Open menu"
                aria-haspopup="dialog"
                onClick={() => setMenuOpen(true)}
              >
                <DashIcon name="menu" />
              </button>
            ) : null}
          </span>
        </header>
        <main id="main-content" className="pc-sd-shell">
          {children}
        </main>
      </div>

      {bare ? null : (
        <nav className="pc-sd-bnav" aria-label="Stall mobile navigation">
          <Link
            href="/dashboard/stall"
            aria-current={isHomeActive ? "page" : undefined}
            className={`pc-sd-bnav-item${isHomeActive ? " is-active" : ""}`}
          >
            <DashIcon name="overview" />
            <span>Home</span>
          </Link>
          <Link
            href="/dashboard/stall/items"
            aria-current={isItemsActive ? "page" : undefined}
            className={`pc-sd-bnav-item${isItemsActive ? " is-active" : ""}`}
          >
            <DashIcon name="items" />
            <span>Items</span>
          </Link>
          <Link
            href="/dashboard/stall/items/new"
            aria-current={isAddActive ? "page" : undefined}
            className={`pc-sd-bnav-item pc-sd-bnav-add${isAddActive ? " is-active" : ""}`}
          >
            <span className="pc-sd-bnav-add-pill">
              <DashIcon name="plus" />
            </span>
            <span>Add</span>
          </Link>
          {hiddenSet.has("/dashboard/stall/messages") ? null : (
            <Link
              href="/dashboard/stall/messages"
              aria-current={isMessagesActive ? "page" : undefined}
              className={`pc-sd-bnav-item${isMessagesActive ? " is-active" : ""}`}
            >
              <span className="pc-sd-bnav-icon">
                <DashIcon name="messages" />
                {unreadMessages > 0 ? (
                  <span className="pc-sd-bnav-badge" aria-label={`${unreadMessages} unread`}>
                    {unreadMessages > 9 ? "9+" : unreadMessages}
                  </span>
                ) : null}
              </span>
              <span>Messages</span>
            </Link>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className={`pc-sd-bnav-item${isMoreActive ? " is-active" : ""}`}
            onClick={() => setMenuOpen(true)}
          >
            <DashIcon name="more" />
            <span>More</span>
          </button>
        </nav>
      )}

      <StallSheet open={menuOpen} title={bare ? "Menu" : "More"} onClose={closeMenu}>
        {renderNav(visibleMoreItems)}
      </StallSheet>
      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onSignOut={onSignOut}
        onSuccess={() => router.push("/login")}
      />
    </div>
  );
}

/** Back link, "Stall name · Plan" badge, title and main button at the top of each screen. */
export function StallPageHead({
  title,
  badge,
  back,
  action,
}: {
  title: string;
  badge: string;
  back?: { href: string; label: string };
  action?: ReactNode;
}) {
  return (
    <>
      <div className="pc-sd-crumb">
        {back ? (
          <Link href={back.href} className="pc-sd-crumb-link">
            <DashIcon name="back" />
            <span>{back.label}</span>
          </Link>
        ) : null}
        <span className="pc-sd-badge is-neutral">{badge}</span>
      </div>
      <div className="pc-sd-title">
        <h1>{title}</h1>
        {action}
      </div>
    </>
  );
}

export function StallLoadState({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="pc-sd-card" role={error ? "alert" : "status"}>
      {error ? (
        <>
          <p>{error}</p>
          <button type="button" className="pc-sd-btn pc-sd-group" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : (
        "Loading..."
      )}
    </div>
  );
}

export function StallMessage({ message }: { message: { ok: boolean; text: string } | null }) {
  return (
    <div aria-live="polite">
      {message ? <p className={`pc-sd-message ${message.ok ? "is-ok" : "is-error"}`}>{message.text}</p> : null}
    </div>
  );
}

/** Lock and plan name next to a control the plan does not include. */
export function PlanBadge({ plan }: { plan: "Plus" | "Pro" }) {
  return (
    <span className="pc-sd-lock-label">
      <DashIcon name="lock" />
      <span className="pc-sd-badge">{plan}</span>
    </span>
  );
}

export function UpgradeLink({ plan }: { plan: "Plus" | "Pro" }) {
  return (
    <Link href={`/dashboard/stall/plan?plan=${plan.toLowerCase()}`} className="pc-sd-btn is-text">
      Upgrade to {plan}
    </Link>
  );
}
