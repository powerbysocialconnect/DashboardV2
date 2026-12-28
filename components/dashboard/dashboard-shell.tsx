"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { SignOutConfirmDialog } from "@/components/auth/SignOutConfirmDialog";
import {
  activeChildHref,
  flattenNav,
  getNavTree,
  isGroupOpen,
  isPathActive,
} from "@/lib/dashboard/navigation";
import { HomeScreenCard, HomeScreenEntry, StandaloneBackBar } from "@/components/dashboard/home-screen/HomeScreenControls";

/** Shared presentation tokens from OpenDesign handoff. */
export const ui = {
  root: "bg-[#FAFAFA] text-[#141312] font-sans text-base leading-relaxed [font-variant-numeric:tabular-nums]",
  panel: "rounded-xl border border-[#E5E0DA] bg-white shadow-[0_2px_8px_rgba(20,19,18,0.03)]",
  heading: "text-[32px] font-semibold leading-tight tracking-[-0.02em]",
  subheading: "text-xl font-semibold leading-snug",
  muted: "text-[#6B625D]",
  focus:
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#141312] focus-visible:ring-4 focus-visible:ring-[#F4B6A6]",
  button:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#E5E0DA] bg-white px-4 py-2 text-base font-medium tracking-[0.02em] text-[#141312] transition-colors duration-150 hover:bg-[#F5F3F1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141312] focus-visible:ring-4 focus-visible:ring-[#F4B6A6] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#141312] px-5 py-3 text-base font-semibold tracking-[0.02em] text-white transition-colors duration-150 hover:bg-[#332E2A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141312] focus-visible:ring-4 focus-visible:ring-[#F4B6A6] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
  input:
    "block min-h-12 w-full rounded-lg border border-[#B8AEA7] bg-white px-3 py-2 text-base text-[#141312] outline-none transition-colors duration-150 placeholder:text-[#756D67] hover:border-[#756D67] focus:border-[#141312] disabled:bg-[#F5F3F1] disabled:text-[#6B625D] aria-[invalid=true]:border-[#A32929] aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-[#A32929] motion-reduce:transition-none",
  label: "mb-2 block font-medium tracking-[0.02em]",
  error: "mt-2 text-sm text-[#A32929]",
  skeleton: "animate-pulse rounded-md bg-[#EDE9E5] motion-reduce:animate-none",
};

export type IconName =
  | "home"
  | "box"
  | "grid"
  | "orders"
  | "truck"
  | "users"
  | "discount"
  | "theme"
  | "settings"
  | "logout"
  | "arrow"
  | "back"
  | "external"
  | "refresh"
  | "menu"
  | "close"
  | "upload"
  | "chevron"
  | "calendar"
  | "message"
  | "mail"
  | "star";

const paths: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10H3Z" />
      <path d="M9 20v-7h6v7" />
    </>
  ),
  box: (
    <>
      <path d="m3 7 9-4 9 4v10l-9 4-9-4Z" />
      <path d="m3 7 9 5 9-5M12 12v9M7 5l10 5" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  orders: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  truck: (
    <>
      <path d="M3 5h11v12H3ZM14 9h4l3 4v4h-7" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5" />
    </>
  ),
  discount: (
    <>
      <path d="M3 3h9l9 9-9 9-9-9Z" />
      <circle cx="8" cy="8" r="1" />
    </>
  ),
  theme: (
    <>
      <path d="M4 4h16v16H4ZM4 10h16M10 10v10" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="3" />
      <circle cx="16" cy="17" r="3" />
    </>
  ),
  logout: (
    <>
      <path d="M9 3H4v18h5M9 12h12m-5-5 5 5-5 5" />
    </>
  ),
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  back: <path d="M20 12H4m6-6-6 6 6 6" />,
  external: (
    <>
      <path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  upload: <path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5" />,
  chevron: <path d="m8 10 4 4 4-4" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 11h18" />
    </>
  ),
  message: (
    <>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  star: (
    <>
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </>
  ),
};

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-5 w-5 shrink-0 ${className}`}
    >
      {paths[name]}
    </svg>
  );
}

export function Brand({ logo }: { logo?: ReactNode }) {
  return logo ? (
    <div className="max-w-full">{logo}</div>
  ) : (
    <span className="block text-xl font-semibold tracking-[-0.02em]">
      PixeoCommerce<span className="text-[#F4B6A6]">.</span>
    </span>
  );
}


export const SITE_MODE_HIDDEN_HREFS = new Set<string>([
  "/dashboard/products",
  "/dashboard/categories",
  "/dashboard/orders",
  "/dashboard/shipping",
  "/dashboard/customers",
  "/dashboard/reviews",
  "/dashboard/discounts",
]);

export function isSiteModeHiddenDashboardPath(pathname: string): boolean {
  if (pathname === "/dashboard/settings/shipping") return true;
  for (const href of SITE_MODE_HIDDEN_HREFS) {
    if (pathname === href || pathname.startsWith(`${href}/`)) {
      return true;
    }
  }
  return false;
}

/** Every reachable sidebar link (top level and sub-links), see lib/dashboard/navigation.ts. */
export function getDashboardNavigation(isSiteMode = false) {
  return flattenNav(isSiteMode);
}

function ViewStoreButton({ storeUrl, isSiteMode = false }: { storeUrl: string; isSiteMode?: boolean }) {
  return (
    <a
      href={storeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`${ui.button} min-h-10 py-1.5`}
    >
      {isSiteMode ? "View website" : "View your store"}
      <Icon name="external" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function filterNavTree<T extends { href: string; children?: { href: string }[] }>(
  tree: T[],
  hidden?: string[]
): T[] {
  if (!hidden || hidden.length === 0) return tree;
  const drop = (href: string) => hidden.some((h) => href === h || href.startsWith(`${h}#`));
  return tree
    .filter((item) => !drop(item.href))
    .map((item) => (item.children ? { ...item, children: item.children.filter((c) => !drop(c.href)) } : item));
}

export type ShellProps = {
  children: ReactNode;
  onSignOut: () => Promise<void>;
  logo?: ReactNode;
  storeName?: string;
  isAdmin?: boolean;
  isSiteMode?: boolean;
  unreadMessagesCount?: number;
  /** Public address of the store, for the always-visible "View your store" button. */
  storeUrl?: string;
  /** Shown above everything in the right column (e.g. the admin editing banner). */
  topBanner?: ReactNode;
  /** Lets an owner with several sites change the active one; shown under the logo. */
  siteSwitcher?: ReactNode;
  /** Menu links to leave out (e.g. billing while an admin edits a client's store). */
  hiddenHrefs?: string[];
};

export default function DashboardShell({
  children,
  onSignOut,
  logo,
  storeName: storeNameProp,
  isAdmin = false,
  isSiteMode = false,
  unreadMessagesCount = 0,
  storeUrl,
  topBanner,
  siteSwitcher,
  hiddenHrefs,
}: ShellProps) {
  const navTree = filterNavTree(getNavTree(isSiteMode), hiddenHrefs);
  const pathname = usePathname();
  const router = useRouter();
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const close = () => drawer.current?.close();


  const content = (mobile: boolean) => (
    <div className="flex min-h-full flex-col p-4">
      <div className="flex min-h-20 items-center justify-between gap-2 px-3">
        <Brand logo={logo} />
        {mobile && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={close}
            className={`flex h-11 w-11 items-center justify-center rounded-lg ${ui.focus}`}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      {siteSwitcher}
      <div className="mx-3 mb-4 border-t border-[#2A2725]" />
      <nav aria-label="Main navigation" className="space-y-1">
        {navTree.map(({ label, href, icon, children }) => {
          const hasChildren = Boolean(children && children.length > 0);
          const open = hasChildren && isGroupOpen(pathname, { label, href, icon, children });
          const activeChild = hasChildren ? activeChildHref(pathname, children!) : null;
          // With sub-links, the open sub-link carries the highlight; otherwise the top-level link does.
          const parentActive = hasChildren ? activeChild === null && isPathActive(pathname, href) : isPathActive(pathname, href);
          return (
            <div key={label}>
              <Link
                href={href}
                prefetch={false}
                onClick={mobile ? close : undefined}
                aria-current={parentActive ? "page" : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-lg px-4 py-3 font-medium tracking-[0.02em] ${ui.focus} ${
                  parentActive
                    ? "bg-white text-[#141312]"
                    : open
                      ? "text-white hover:bg-[#2A2725]"
                      : "text-[#A8A29E] hover:bg-[#2A2725] hover:text-white"
                }`}
              >
                <Icon name={icon} />
                <span className="flex-1">{label}</span>
                {href === "/dashboard/messages" && unreadMessagesCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-semibold text-white">
                    {unreadMessagesCount}
                  </span>
                )}
              </Link>
              {open && (
                <ul className="mb-1 ml-[26px] mt-1 space-y-0.5 border-l border-[#2A2725] pl-3">
                  {children!.map((child) => {
                    const childActive = activeChild === child.href;
                    return (
                      <li key={child.href + child.label}>
                        <Link
                          href={child.href}
                          prefetch={false}
                          onClick={mobile ? close : undefined}
                          aria-current={childActive ? "page" : undefined}
                          className={`flex min-h-10 items-center rounded-md px-3 text-[15px] ${ui.focus} ${
                            childActive
                              ? "bg-[#2A2725] font-semibold text-white"
                              : "text-[#A8A29E] hover:bg-[#2A2725] hover:text-white"
                          }`}
                        >
                          {child.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      <div className="mt-auto pt-12">
        <div className="border-t border-[#2A2725] px-3 pt-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#49413C] text-[#F4B6A6]">
              <Icon name="box" />
            </span>
            <div className="min-w-0">
              <span className="block break-words font-medium text-white">
                {storeNameProp || (isSiteMode ? "My website" : "My Store")}
              </span>
              <span className="block text-sm text-[#A8A29E]">
                {isSiteMode ? "Website dashboard" : "Merchant Dashboard"}
              </span>
            </div>
          </div>
          {isAdmin && (
            <Link
              href="/admin"
              prefetch={false}
              onClick={mobile ? close : undefined}
              className={`mt-4 flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-[#A8A29E] hover:bg-[#2A2725] hover:text-white ${ui.focus}`}
            >
              <Icon name="users" />
              Admin Dashboard
            </Link>
          )}
          {mobile ? <HomeScreenEntry variant="store" onBeforeOpen={close} /> : null}
          <button
            type="button"
            onClick={() => {
              if (mobile) {
                close();
                trigger.current?.focus();
              }
              setConfirmSignOut(true);
            }}
            className={`mt-2 flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-[#A8A29E] hover:bg-[#2A2725] hover:text-white ${ui.focus}`}
          >
            <Icon name="logout" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`${ui.root} min-h-screen lg:grid lg:grid-cols-[256px_minmax(0,1fr)]`}
    >
      <aside className="sticky top-0 hidden h-screen overflow-y-auto bg-[#141312] text-white lg:block">
        {content(false)}
      </aside>
      <div className="min-w-0">
        {topBanner}
        {storeUrl && (
          <div className="hidden items-center justify-end gap-3 border-b border-[#E5E0DA] bg-white px-8 py-3 lg:flex">
            <ViewStoreButton storeUrl={storeUrl} isSiteMode={isSiteMode} />
          </div>
        )}
        <header className="flex min-h-20 items-center justify-between gap-4 border-b border-[#E5E0DA] bg-white px-4 lg:hidden">
          <Brand logo={logo} />
          <button
            ref={trigger}
            type="button"
            aria-label="Open navigation"
            aria-haspopup="dialog"
            onClick={() => drawer.current?.showModal()}
            className={ui.button}
          >
            <Icon name="menu" />
          </button>
        </header>
        {storeUrl && (
          <div className="flex justify-end border-b border-[#E5E0DA] bg-white px-4 py-2 lg:hidden">
            <ViewStoreButton storeUrl={storeUrl} isSiteMode={isSiteMode} />
          </div>
        )}
        <StandaloneBackBar variant="store" />
        <main
          id="main-content"
          className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8 xl:p-10"
        >
          <HomeScreenCard variant="store" noun={isSiteMode ? "website" : "store"} />
          {children}
        </main>
      </div>
      <dialog
        ref={drawer}
        aria-label={isSiteMode ? "Website navigation" : "Store navigation"}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        onClose={() => {
          if (!confirmSignOut) trigger.current?.focus();
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(320px,calc(100%-32px))] max-w-none border-0 bg-[#141312] p-0 text-white backdrop:bg-black/40"
      >
        <div className="min-h-full">{content(true)}</div>
      </dialog>
      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onSignOut={onSignOut}
        onSuccess={() => router.push("/login")}
      />
    </div>
  );
}
