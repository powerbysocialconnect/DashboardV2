"use client";

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgePercent,
  Bell,
  ChevronDown,
  Database,
  ExternalLink,
  Globe,
  House,
  Lock,
  LogOut,
  Mail,
  Menu as MenuIcon,
  Palette,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  PencilRuler,
  Store,
  CreditCard,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import { DashIcon } from "@/components/stalls/StallIcon";
import { siteWords } from "@/lib/stalls/siteWords";
import { ActiveStallContext, useStallSay } from "@/components/stalls/useActiveStall";
import { HomeScreenCard, HomeScreenEntry, StandaloneBackBar } from "@/components/dashboard/home-screen/HomeScreenControls";
import {
  ADMIN_ICON,
  AdminMenu,
  AdminMenuItem,
  AdminMenuLink,
  AdminMenuSeparator,
} from "@/components/stalls/StallAdminMenu";
import "./stall-dashboard.css";
import "./stall-admin.css";

type NavLeaf = { label: string; href: string; icon?: LucideIcon; external?: boolean; badge?: "messages" };
type NavGroup = { label: string; icon: LucideIcon; children: NavLeaf[] };
type NavEntry = NavLeaf | NavGroup;
type NavSection = { title: string; entries: NavEntry[] };

const isGroup = (entry: NavEntry): entry is NavGroup => "children" in entry;

/** The menu, in the order of the approved frames. Pages that are not built yet are simply not listed. */
const NAV: NavSection[] = [
  {
    title: "Main menu",
    entries: [
      { label: "Overview", href: "/dashboard/stall", icon: House },
      {
        label: "My stall",
        icon: Store,
        children: [
          { label: "Items", href: "/dashboard/stall/items" },
          { label: "Orders", href: "/dashboard/stall/orders" },
          { label: "Messages", href: "/dashboard/stall/messages", badge: "messages" },
          { label: "Shipping", href: "/dashboard/stall/shipping" },
        ],
      },
      { label: "Payouts", href: "/dashboard/stall/payouts", icon: Database },
      { label: "Subscribers", href: "/dashboard/stall/subscribers", icon: Mail },
      {
        label: "Promotions",
        icon: BadgePercent,
        children: [
          { label: "Discount codes", href: "/dashboard/stall/discounts" },
          { label: "Stall sale", href: "/dashboard/stall/sales" },
        ],
      },
    ],
  },
  {
    title: "Stall",
    entries: [
      { label: "Theme", href: "/dashboard/stall/theme", icon: Palette },
      { label: "Social icons", href: "/dashboard/stall/social-icons", icon: Share2 },
      { label: "Own domain", href: "/dashboard/stall/domain", icon: Globe },
      { label: "Co-owners", href: "/dashboard/stall/co-owners", icon: Users },
      { label: "Plan", href: "/dashboard/stall/plan", icon: CreditCard },
      { label: "Settings", href: "/dashboard/stall/settings", icon: Settings },
      { label: "Custom stall", href: "/dashboard/stall/custom-request", icon: PencilRuler },
    ],
  },
  {
    title: "Stall channels",
    entries: [
      { label: "My stall page", href: "@stall", icon: ExternalLink, external: true },
      // Booth stays out of the menu until its branch is merged: no dead links.
      { label: "Buying", href: "/buying", icon: ShoppingBag },
    ],
  },
];

const ITEMS_HREF = "/dashboard/stall/items";
const MESSAGES_HREF = "/dashboard/stall/messages";

function isSelected(href: string, pathname: string) {
  if (href === "/dashboard/stall") return pathname === href;
  if (href === "/dashboard/stall/theme" && pathname.startsWith("/dashboard/theme")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ME";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase();
}

/**
 * Frame for every stall screen: a light sidebar with folding groups, a top bar with search, notifications
 * and messages, and on phones the same sidebar as a slide-in drawer. Styles: stall-admin.css (.pc-owner-*).
 */
export function StallDashboardShell({
  pathname,
  homeHref = "/dashboard/stall",
  stallUrl,
  isAdmin = false,
  unreadMessages = 0,
  ownerName,
  coOwner = false,
  upgraded = false,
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
  /** Shown at the foot of the sidebar. */
  ownerName?: string;
  coOwner?: boolean;
  /** The stall is a store now: the menu says "store". */
  upgraded?: boolean;
  topBanner?: ReactNode;
  siteSwitcher?: ReactNode;
  hiddenHrefs?: string[];
  /** Setup has no stall yet, so its menu only has "Sign out". */
  bare?: boolean;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isPhone, setIsPhone] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const say = siteWords(upgraded);
  const hiddenSet = new Set(hiddenHrefs ?? []);
  const closeDrawer = () => {
    setDrawerOpen(false);
    openerRef.current?.focus();
  };
  const drawerRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  // The drawer only exists on phones (< 768px).
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Close the drawer after a page change, on Escape, and when the window grows past a phone.
  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => {
    if (!isPhone) setDrawerOpen(false);
  }, [isPhone]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        openerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = previous;
    };
  }, [drawerOpen]);

  const resolveHref = (leaf: NavLeaf) => (leaf.href === "@stall" ? stallUrl : leaf.href);
  const visible = (leaf: NavLeaf) => !hiddenSet.has(leaf.href) && resolveHref(leaf) !== undefined;

  const sections = bare
    ? []
    : NAV.map((section) => ({
        ...section,
        entries: section.entries
          .map((entry) =>
            isGroup(entry) ? { ...entry, children: entry.children.filter(visible) } : entry
          )
          .filter((entry) => (isGroup(entry) ? entry.children.length > 0 : visible(entry))),
      })).filter((section) => section.entries.length > 0);

  const renderLeaf = (leaf: NavLeaf, sub: boolean) => {
    const href = resolveHref(leaf) as string;
    const selected = !leaf.external && isSelected(href, pathname);
    const Icon = leaf.icon;
    const content = (
      <>
        {Icon ? <Icon {...ADMIN_ICON} size={18} aria-hidden="true" /> : null}
        <span>{say(leaf.label)}</span>
        {leaf.badge === "messages" && unreadMessages > 0 ? (
          <span className="pc-owner-count" aria-label={`${unreadMessages} unread`}>
            {unreadMessages > 99 ? "99+" : unreadMessages}
          </span>
        ) : null}
      </>
    );
    const className = `pc-owner-link${sub ? " is-sub" : ""}${selected ? " is-selected" : ""}`;
    return leaf.external ? (
      <a key={leaf.label} href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {content}
      </a>
    ) : (
      <Link key={leaf.label} href={href} prefetch={false} className={className} aria-current={selected ? "page" : undefined}>
        {content}
      </Link>
    );
  };

  const renderGroup = (group: NavGroup) => {
    const holdsCurrent = group.children.some((c) => isSelected(c.href, pathname));
    // Open by default; the owner can fold it. The group holding the current page never stays shut.
    const open = holdsCurrent || folded[group.label] !== true;
    const Icon = group.icon;
    const id = `pc-owner-group-${group.label.toLowerCase().replace(/\s+/g, "-")}`;
    return (
      <div key={group.label} className="pc-owner-group">
        <button
          type="button"
          className="pc-owner-link is-group"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setFolded((prev) => ({ ...prev, [group.label]: open }))}
        >
          <Icon {...ADMIN_ICON} size={18} aria-hidden="true" />
          <span>{say(group.label)}</span>
          <ChevronDown className="pc-owner-chevron" {...ADMIN_ICON} size={14} aria-hidden="true" />
        </button>
        <div id={id} className="pc-owner-sub" hidden={!open}>
          {group.children.map((child) => renderLeaf(child, true))}
        </div>
      </div>
    );
  };

  const brand = (
    <Link href={homeHref} prefetch={false} className="pc-owner-brand">
      <img src="/pixeo-mark.png" alt="" width={28} height={28} />
      <span>PixeoCommerce</span>
    </Link>
  );

  const name = ownerName?.trim() || "Your account";
  const roleLabel = coOwner ? "Co-owner" : say("Stall owner");
  const showMessages = !bare && !hiddenSet.has(MESSAGES_HREF);

  const focusSearch = () => {
    const field = document.getElementById("pc-owner-items-search") as HTMLInputElement | null;
    if (field) {
      field.scrollIntoView({ block: "center", behavior: "smooth" });
      field.focus();
    } else {
      router.push(`${ITEMS_HREF}?focus=1`);
    }
  };

  return (
    <div className={`pc-sd-wrap pc-owner${bare ? " is-bare" : ""}`}>
      <div className={`pc-owner-scrim${drawerOpen ? " is-open" : ""}`} onClick={closeDrawer} aria-hidden="true" />
      <aside
        ref={drawerRef}
        id="pc-owner-sidebar"
        className={`pc-owner-sidebar${drawerOpen ? " is-open" : ""}`}
        aria-label={say("Stall menu")}
        role={isPhone ? "dialog" : undefined}
        aria-modal={isPhone && drawerOpen ? true : undefined}
        // Closed drawers must not take focus on a phone.
        {...(isPhone && !drawerOpen ? { inert: true } : {})}
      >
        <div className="pc-owner-sidebar-head">
          {brand}
          <button type="button" className="pc-owner-icon-btn pc-owner-close" aria-label="Close menu" onClick={closeDrawer}>
            <X {...ADMIN_ICON} size={18} aria-hidden="true" />
          </button>
        </div>
        {siteSwitcher ? <div className="pc-sd-switcher">{siteSwitcher}</div> : null}
        <nav className="pc-owner-nav" aria-label={say("Stall dashboard")}>
          {sections.map((section) => (
            <div key={section.title} className="pc-owner-section">
              <p className="pc-owner-label">{say(section.title)}</p>
              {section.entries.map((entry) => (isGroup(entry) ? renderGroup(entry) : renderLeaf(entry, false)))}
            </div>
          ))}
        </nav>
        <div className="pc-owner-owner">
          <HomeScreenEntry variant="stall" onBeforeOpen={closeDrawer} />
          <AdminMenu
            label="Account"
            side="top"
            align="start"
            trigger={
              <button type="button" className="pc-owner-owner-btn">
                <span className="pc-owner-avatar" aria-hidden="true">
                  {initialsOf(name)}
                </span>
                <span className="pc-owner-owner-text">
                  <strong>{name}</strong>
                  <small>{roleLabel}</small>
                </span>
                <ChevronDown {...ADMIN_ICON} size={14} aria-hidden="true" />
              </button>
            }
          >
            {isAdmin ? (
              <AdminMenuLink href="/admin" icon={<Lock {...ADMIN_ICON} aria-hidden="true" />}>
                Admin dashboard
              </AdminMenuLink>
            ) : null}
            {isAdmin ? <AdminMenuSeparator /> : null}
            <AdminMenuItem icon={<LogOut {...ADMIN_ICON} aria-hidden="true" />} onSelect={() => setConfirmSignOut(true)}>
              Sign out
            </AdminMenuItem>
          </AdminMenu>
        </div>
      </aside>

      <div className="pc-sd-page">
        {topBanner}
        <header className="pc-owner-bar">
          <button
            ref={openerRef}
            type="button"
            className="pc-owner-icon-btn pc-owner-opener"
            aria-label="Open menu"
            aria-controls="pc-owner-sidebar"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon {...ADMIN_ICON} size={18} aria-hidden="true" />
          </button>
          <span className="pc-owner-bar-brand">{brand}</span>
          {bare ? null : (
            <form
              className="pc-owner-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                const q = query.trim();
                router.push(q ? `${ITEMS_HREF}?q=${encodeURIComponent(q)}` : ITEMS_HREF);
              }}
            >
              <Search {...ADMIN_ICON} size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search..."
                aria-label="Search your items"
                autoComplete="off"
              />
            </form>
          )}
          {bare ? null : (
            <span className="pc-owner-bar-end">
              <button type="button" className="pc-owner-icon-btn pc-owner-bar-search" aria-label="Search items" onClick={focusSearch}>
                <Search {...ADMIN_ICON} size={18} aria-hidden="true" />
              </button>
              <AdminMenu
                label="Notifications"
                trigger={
                  <button type="button" className="pc-owner-icon-btn" aria-label="Notifications">
                    <Bell {...ADMIN_ICON} size={18} aria-hidden="true" />
                  </button>
                }
              >
                {showMessages && unreadMessages > 0 ? (
                  <AdminMenuLink href={MESSAGES_HREF}>
                    {unreadMessages} unread {unreadMessages === 1 ? "message" : "messages"}
                  </AdminMenuLink>
                ) : (
                  <p className="pc-owner-menu-note">Nothing new right now.</p>
                )}
              </AdminMenu>
              {showMessages ? (
                <Link
                  href={MESSAGES_HREF}
                  prefetch={false}
                  className="pc-owner-icon-btn"
                  aria-label={unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : "Messages"}
                >
                  <Mail {...ADMIN_ICON} size={18} aria-hidden="true" />
                  {unreadMessages > 0 ? <span className="pc-owner-dot" aria-hidden="true" /> : null}
                </Link>
              ) : null}
            </span>
          )}
        </header>
        <StandaloneBackBar variant="stall" />
        <main id="main-content" className="pc-sd-shell">
          {bare ? null : <HomeScreenCard variant="stall" noun="stall" />}
          {children}
        </main>
      </div>

      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onSignOut={onSignOut}
        onSuccess={() => router.push("/login")}
      />
    </div>
  );
}

/** Back link, title and main button at the top of each screen. The approved frames drop the "Stall name · Plan" tag, so `badge` is kept only so pages need no change. */
export function StallPageHead({
  title,
  badge: _badge,
  back,
  action,
}: {
  title: string;
  badge?: string;
  back?: { href: string; label: string };
  action?: ReactNode;
}) {
  return (
    <>
      {back ? (
        <div className="pc-sd-crumb">
          <Link href={back.href} prefetch={false} className="pc-sd-crumb-link" data-own-back>
            <DashIcon name="back" />
            <span>{back.label}</span>
          </Link>
        </div>
      ) : null}
      <div className="pc-sd-title">
        <h1>{title}</h1>
        {action}
      </div>
    </>
  );
}

export function StallLoadState({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div
      className="pc-sd-card"
      role={error ? "alert" : "status"}
      aria-label={error ? undefined : "Loading"}
    >
      {error ? (
        <>
          <p>{error}</p>
          <button type="button" className="pc-sd-btn pc-sd-group" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : (
        <div className="pc-sd-skel-stack" aria-hidden="true">
          <span className="pc-sd-skel pc-sd-skel-title" />
          <span className="pc-sd-skel pc-sd-skel-sub" />
          <span className="pc-sd-skel-list">
            <span className="pc-sd-skel-row">
              <span className="pc-sd-skel pc-sd-skel-line" />
              <span className="pc-sd-skel pc-sd-skel-input" />
            </span>
            <span className="pc-sd-skel-row">
              <span className="pc-sd-skel pc-sd-skel-line" />
              <span className="pc-sd-skel pc-sd-skel-input" />
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

export function StallMessage({ message }: { message: { ok: boolean; text: string } | null }) {
  const say = useStallSay();
  return (
    <div aria-live="polite">
      {message ? <p className={`pc-sd-message ${message.ok ? "is-ok" : "is-error"}`}>{message.ok ? message.text : say(message.text)}</p> : null}
    </div>
  );
}

/** Lock and plan name next to a control the plan does not include. */
export function PlanBadge({ plan }: { plan: "Plus" | "Pro" }) {
  // A co-owner of a store that was a stall has no stall plan to move to, so none is named.
  const noStallPlans = Boolean(useContext(ActiveStallContext)?.itemRoom);
  return (
    <span className="pc-sd-lock-label">
      <DashIcon name="lock" />
      {noStallPlans ? <span className="sr-only">Locked</span> : <span className="pc-sd-badge">{plan}</span>}
    </span>
  );
}

export function UpgradeLink({ plan }: { plan: "Plus" | "Pro" }) {
  if (useContext(ActiveStallContext)?.itemRoom) return null;
  return (
    <Link href={`/dashboard/stall/plan?plan=${plan.toLowerCase()}`} prefetch={false} className="pc-sd-btn is-text">
      Upgrade to {plan}
    </Link>
  );
}
