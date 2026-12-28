"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useEffect, useState, useCallback } from "react";
import { activeStoreFilter } from "@/lib/dashboard/activeStore";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { completeOnboardingTask } from "@/lib/stores/onboarding";
import type {
  Store,
  Profile,
  StoreOnboardingTask,
  StoreBillingSettings,
  Order,
  PlanLimit,
} from "@/types/database";
import { StoreStatusBadge } from "@/components/admin/StoreStatusBadge";
import { OnboardingChecklist } from "@/components/admin/OnboardingChecklist";
import { Icon, ui } from "@/components/dashboard/dashboard-shell";
import { UsageMeters } from "@/components/dashboard/UsageMeters";
import { SetupGuide } from "@/components/dashboard/SetupGuide";
import { PausedImportBanner } from "@/components/imports/PausedImportBanner";
import { NewMessagesCard } from "@/components/dashboard/NewMessagesCard";
import { ENQUIRIES_CHANGED_EVENT, fetchUnreadEnquiryCount } from "@/lib/dashboard/contactEnquiriesClient";
import { buildSetupSteps } from "@/lib/dashboard/setupSteps";
import { fetchMenus } from "@/lib/dashboard/menusClient";
import {
  filterOnboardingTasks,
  getSitePlanLabel,
} from "@/lib/themes/siteMode";
import { useDashboardSiteMode } from "@/components/dashboard/SiteModeContext";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { accountBillingUrl } from "@/lib/billing/storePlanOffers";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";
import {
  Package,
  ShoppingCart,
  DollarSign,
  Users,
  Plus,
  Eye,
  CreditCard,
  Clock,
  TrendingUp,
  Percent,
  Calendar,
  RefreshCcw,
  Truck,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";

interface DashboardStats {
  productCount: number;
  orderCount: number;
  totalRevenue: number;
  customerCount: number;
  ordersToday: number;
  productsInStock: number;
  lowStockCount: number;
  activeDiscounts: number;
  salesData: { date: string; amount: number }[];
}

function SalesChart({
  points,
  formatCurrency,
}: {
  points: { label: string; revenue: number }[];
  formatCurrency: (amount: number) => string;
}) {
  const min = Math.min(0, ...points.map((p) => p.revenue));
  const max = Math.max(1, ...points.map((p) => p.revenue));
  const y = (value: number) => 190 - ((value - min) / (max - min)) * 160;
  const x = (index: number) =>
    points.length === 1 ? 320 : 64 + (index / (points.length - 1)) * 536;
  const line = points.map((p, i) => `${x(i)},${y(p.revenue)}`).join(" ");

  return (
    <>
      <svg
        role="img"
        aria-label="Revenue over the last 30 days"
        viewBox="0 0 640 240"
        width="640"
        height="240"
        className="block h-auto w-full"
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const value = min + ((max - min) * i) / 4;
          return (
            <g key={i}>
              <line
                x1="64"
                x2="600"
                y1={y(value)}
                y2={y(value)}
                stroke="#E5E0DA"
              />
              <text
                x="52"
                y={y(value) + 4}
                textAnchor="end"
                fontSize="12"
                fill="#6B625D"
              >
                {formatCurrency(value)}
              </text>
            </g>
          );
        })}
        <polyline
          points={line}
          fill="none"
          stroke="#141312"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(p.revenue)}
            r="3"
            fill="#F4B6A6"
            stroke="#141312"
          >
            <title>
              {p.label}: {formatCurrency(p.revenue)}
            </title>
          </circle>
        ))}
        <text x="64" y="224" fill="#6B625D" fontSize="12">
          {points[0].label}
        </text>
        {points.length > 1 && (
          <text
            x="600"
            y="224"
            textAnchor="end"
            fill="#6B625D"
            fontSize="12"
          >
            {points[points.length - 1].label}
          </text>
        )}
      </svg>
      <details className="mt-2 text-sm">
        <summary className={`w-fit cursor-pointer rounded py-2 ${ui.focus}`}>
          View revenue values
        </summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {points.map((p, i) => (
            <div key={i}>
              <dt className={ui.muted}>{p.label}</dt>
              <dd>{formatCurrency(p.revenue)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="flex flex-wrap justify-between gap-4">
        <div className={`${ui.skeleton} h-10 w-56`} />
        <div className={`${ui.skeleton} h-10 w-64`} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={`${ui.panel} p-5`}>
            <div className={`${ui.skeleton} h-4 w-28`} />
            <div className={`${ui.skeleton} my-4 h-10 w-24`} />
            <div className={`${ui.skeleton} h-4 w-24`} />
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className={`${ui.panel} p-6`}>
          <div className={`${ui.skeleton} h-56 w-full`} />
        </div>
        <div className={`${ui.panel} p-6`}>
          <div className={`${ui.skeleton} h-56 w-full`} />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const w = useSiteWords();
  const siteMode = useDashboardSiteMode();
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<DashboardStats>({
    productCount: 0,
    orderCount: 0,
    totalRevenue: 0,
    customerCount: 0,
    ordersToday: 0,
    productsInStock: 0,
    lowStockCount: 0,
    activeDiscounts: 0,
    salesData: [],
  });
  const [tasks, setTasks] = useState<StoreOnboardingTask[]>([]);
  // Unread website contact enquiries; the card above the metrics shows when this is above 0.
  const [newEnquiries, setNewEnquiries] = useState(0);
  const [billing, setBilling] = useState<StoreBillingSettings | null>(null);
  const [planLimit, setPlanLimit] = useState<PlanLimit | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [setupFacts, setSetupFacts] = useState({ pageCount: 0, menuItemCount: 0, hasShipping: false });
  const router = useRouter();
  const supabase = createClient();

  const loadDashboard = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login");
      return;
    }

    const { data: stores } = await supabase
      .from("stores")
      .select("*")
      .eq(...(await activeStoreFilter(user.id)))
      .order("created_at", { ascending: false })
      .limit(1);

    if (!stores || stores.length === 0) {
      router.push("/login");
      return;
    }

    const currentStore = stores[0] as Store;
    setStore(currentStore);

    const { data: profileData } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    if (profileData) setProfile(profileData as Profile);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      productsResult,
      ordersResult,
      customersResult,
      tasksResult,
      billingResult,
      recentOrdersResult,
      discountsResult,
    ] = await Promise.all([
      supabase
        .from("products")
        .select("id, stock")
        .eq("store_id", currentStore.id)
        .eq("is_demo", false),
      supabase
        .from("orders")
        .select("id, total, created_at, status")
        .eq("store_id", currentStore.id),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("store_id", currentStore.id),
      supabase
        .from("store_onboarding_tasks")
        .select("*")
        .eq("store_id", currentStore.id)
        .order("created_at"),
      supabase
        .from("store_billing_settings")
        .select("*")
        .eq("store_id", currentStore.id)
        .maybeSingle(),
      supabase
        .from("orders")
        .select("*")
        .eq("store_id", currentStore.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("discounts")
        .select("id")
        .eq("store_id", currentStore.id)
        .eq("is_active", true),
    ]);

    // Process Orders for Trends
    const orders = ordersResult.data || [];
    const totalRevenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
    const ordersToday = orders.filter(o => new Date(o.created_at) >= startOfToday).length;

    // Process Products for Stock
    const products = productsResult.data || [];
    const inStockCount = products.filter(p => (p.stock || 0) > 0).length;
    const lowStockCount = products.filter(p => (p.stock || 0) > 0 && (p.stock || 0) < 5).length;

    // Create Chart Data (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const salesByDay: Record<string, number> = {};
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      salesByDay[d.toISOString().split('T')[0]] = 0;
    }

    orders.forEach(o => {
      const day = o.created_at.split('T')[0];
      if (salesByDay[day] !== undefined) {
        salesByDay[day] += (o.total || 0);
      }
    });

    const salesData = Object.entries(salesByDay)
      .map(([date, amount]) => ({ date, amount }))
      .sort((a, b) => a.date.localeCompare(b.date));

    setStats({
      productCount: products.length,
      orderCount: orders.length,
      totalRevenue,
      customerCount: customersResult.count ?? 0,
      ordersToday,
      productsInStock: inStockCount,
      lowStockCount,
      activeDiscounts: discountsResult.data?.length ?? 0,
      salesData,
    });

    if (tasksResult.data)
      setTasks(tasksResult.data as StoreOnboardingTask[]);
    if (billingResult.data)
      setBilling(billingResult.data as StoreBillingSettings);
    if (recentOrdersResult.data)
      setRecentOrders(recentOrdersResult.data as Order[]);

    let latestEventPlan = null;
    try {
      const { data: eventData } = await supabase
        .from("subscription_events")
        .select("plan_name")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (eventData) latestEventPlan = eventData.plan_name;
    } catch (e) { }

    const currentPlan =
      resolveStorePlan(currentStore).plan?.displayName ?? "No plan";

    if (currentPlan && currentPlan !== "Free") {
      const { data: limitData } = await supabase
        .from("plan_limits")
        .select("*")
        .eq("plan_name", currentPlan)
        .maybeSingle();
      if (limitData) setPlanLimit(limitData as PlanLimit);
    }

    // Facts for the Set up your store guide. Failures just leave a step unticked.
    try {
      const [pagesRes, menus, shipRes] = await Promise.all([
        fetch(`/api/dashboard/stores/${currentStore.id}/pages`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetchMenus(currentStore.id),
        supabase.from("shipping_profiles").select("id", { count: "exact", head: true }).eq("store_id", currentStore.id),
      ]);
      const pageList = Array.isArray(pagesRes?.pages) ? pagesRes.pages : Array.isArray(pagesRes) ? pagesRes : [];
      const countItems = (items: any[]): number => items.reduce((n, i) => n + 1 + countItems(i.children || []), 0);
      setSetupFacts({
        pageCount: pageList.length,
        menuItemCount: (menus || []).reduce((n, m) => n + countItems(m.items || []), 0),
        hasShipping: (shipRes.count ?? 0) > 0,
      });
    } catch {}

    setLoading(false);
  }, [supabase, router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const storeIdForEnquiries = store?.id;
  useEffect(() => {
    if (!storeIdForEnquiries) return;
    let cancelled = false;
    const refresh = () => {
      fetchUnreadEnquiryCount(storeIdForEnquiries).then((n) => {
        if (!cancelled) setNewEnquiries(n);
      });
    };
    refresh();
    window.addEventListener(ENQUIRIES_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ENQUIRIES_CHANGED_EVENT, refresh);
    };
  }, [storeIdForEnquiries]);

  const handleToggleTask = useCallback(
    async (taskKey: string, completed: boolean) => {
      if (!store) return;
      if (completed) {
        await completeOnboardingTask(supabase, store.id, taskKey);
      } else {
        await supabase
          .from("store_onboarding_tasks")
          .update({ is_completed: false, completed_at: null })
          .eq("store_id", store.id)
          .eq("task_key", taskKey);
      }
      const { data } = await supabase
        .from("store_onboarding_tasks")
        .select("*")
        .eq("store_id", store.id)
        .order("created_at");
      if (data) setTasks(data as StoreOnboardingTask[]);
    },
    [store, supabase]
  );

  if (loading) return <DashboardSkeleton />;

  if (!store) return null;

  const trialDaysRemaining = store.trial_ends_at
    ? Math.max(
      0,
      Math.ceil(
        (new Date(store.trial_ends_at).getTime() - Date.now()) /
        (1000 * 60 * 60 * 24)
      )
    )
    : null;

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: store.currency || "GBP",
    }).format(amount);

  const todayFormatted = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const revenuePoints = stats.salesData.map((d) => ({
    label: new Date(d.date).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    }),
    revenue: d.amount,
  }));
  const hasRevenue = revenuePoints.some((p) => p.revenue > 0);

  const cards = [
    ["Total Sales", formatCurrency(stats.totalRevenue), "Last 30 days"],
    ["Orders Today", stats.ordersToday.toString(), "Today"],
    [
      "Products in Stock",
      stats.productsInStock.toString(),
      `${stats.lowStockCount} low stock alerts`,
    ],
    [
      "Active Discounts",
      stats.activeDiscounts.toString(),
      "Current promotions",
    ],
  ];
  const quickSetupItems = siteMode
    ? ([
        ["Theme & Design", "/dashboard/theme", "theme"],
        ["Messages", "/dashboard/messages", "message"],
        ["Settings", "/dashboard/settings", "settings"],
      ] as const)
    : ([
        ["New Product", "/dashboard/products/new", "box"],
        ["Shipping", "/dashboard/shipping", "truck"],
        ["Discounts", "/dashboard/discounts", "discount"],
      ] as const);

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className={ui.heading}>Dashboard Overview</h1>
          <p className={`mt-2 max-w-[65ch] ${ui.muted}`}>
            A clear view of your {w.site}, all in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E5E0DA] bg-white px-4 text-sm">
            <Icon name="calendar" />
            {todayFormatted}
          </span>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className={ui.button}
          >
            <Icon name="refresh" />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>

      {store && (
        <div className="mb-6 empty:hidden">
          <PausedImportBanner storeId={store.id} />
        </div>
      )}

      {!siteMode && (
        <SetupGuide
          steps={buildSetupSteps({
            productCount: stats.productCount,
            hasLogo: !!store.logo_url,
            pageCount: setupFacts.pageCount,
            menuItemCount: setupFacts.menuItemCount,
            paymentsConnected: !!store.stripe_connected,
            hasShipping: setupFacts.hasShipping,
            hasDomain: !!store.custom_storefront_url,
            isLive: !!(store.launched_at || store.published_at),
          })}
        />
      )}

      <NewMessagesCard count={newEnquiries} words={w} />

      {siteMode && (
        <section
          aria-labelledby="site-upgrade-title"
          className={`${ui.panel} mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}
        >
          <div className="max-w-[65ch]">
            <h2 id="site-upgrade-title" className={ui.subheading}>
              Your plan: {getSitePlanLabel(store)} (website only)
            </h2>
            <p className={`mt-2 ${ui.muted}`}>
              Want to sell products? Upgrade to a store plan to add a shop.
            </p>
          </div>
          <a
            href={accountBillingUrl(store?.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#18181B] px-6 text-base font-semibold text-[#FAF7F2] transition-colors duration-150 hover:bg-[#27272A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141312] focus-visible:ring-4 focus-visible:ring-[#F4B6A6] motion-reduce:transition-none"
          >
            See store plans
            <Icon name="external" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </section>
      )}

      {store && (
        <div className="mb-6">
          <UsageMeters storeId={store.id} variant="home" isWebsite={siteMode} />
        </div>
      )}

      {!siteMode && (
        <section
          aria-label={`${w.Site} metrics`}
          className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {cards.map(([label, value, helper]) => (
            <article key={label} className={`${ui.panel} p-5`}>
              <h2 className={`font-medium ${ui.muted}`}>{label}</h2>
              <p className="my-3 whitespace-nowrap text-[32px] font-semibold leading-tight tracking-[-0.02em]">
                {value}
              </p>
              <p className={`text-sm ${ui.muted}`}>{helper}</p>
            </article>
          ))}
        </section>
      )}

      <div className={siteMode ? "grid items-start gap-6" : "grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]"}>
        {!siteMode && (
          <section className={`${ui.panel} min-w-0 p-5 sm:p-6`}>
            <h2 className={ui.subheading}>Sales Trends</h2>
            <p className={`mt-1 text-sm ${ui.muted}`}>
              Revenue over the last 30 days
            </p>
            <div className="mt-6">
              {hasRevenue ? (
                <SalesChart
                  points={revenuePoints}
                  formatCurrency={formatCurrency}
                />
              ) : (
                <div className="flex min-h-56 flex-col items-center justify-center rounded-lg border border-dashed border-[#E5E0DA] bg-[#FAFAFA] p-6 text-center">
                  <span className="font-medium">No revenue data to display</span>
                  <p className={`mt-2 max-w-[36ch] text-sm ${ui.muted}`}>
                    Revenue for this period will appear here when it is available.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        <section className={`${ui.panel} p-5 sm:p-6`}>
          <h2 className={ui.subheading}>Quick Setup</h2>
          <p className={`mt-1 text-sm ${ui.muted}`}>
            Your next steps, within reach.
          </p>
          <div className="mt-6 space-y-3">
            {quickSetupItems.map(([label, href, icon]) => (
              <Link
                key={label}
                href={href}
                className={`${ui.button} w-full justify-between`}
              >
                <span className="flex items-center gap-3">
                  <Icon name={icon} />
                  {label}
                </span>
                <Icon name="arrow" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      {!siteMode && (
        <section className={`${ui.panel} mt-6 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className={ui.subheading}>Recent Orders</h2>
          <Link
            href="/dashboard/orders"
            className={`inline-flex min-h-11 items-center gap-2 rounded text-sm font-medium underline underline-offset-4 ${ui.focus}`}
          >
            View All Orders
            <Icon name="arrow" />
          </Link>
        </div>
        {!recentOrders.length ? (
          <div className="py-12 text-center">
            <p className="font-medium">No recent orders</p>
            <p className={`mt-2 text-sm ${ui.muted}`}>
              Your latest orders will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-4">
            <div
              aria-hidden="true"
              className={`hidden grid-cols-4 border-b border-[#E5E0DA] pb-3 text-sm md:grid ${ui.muted}`}
            >
              <span>Order</span>
              <span>Date</span>
              <span>Amount</span>
              <span>Status</span>
            </div>
            <ul>
              {recentOrders.map((order) => (
                <li
                  key={order.id}
                  className="grid grid-cols-2 gap-3 border-b border-[#E5E0DA] py-4 last:border-b-0 md:grid-cols-4 md:items-center"
                >
                  <Link
                    href="/dashboard/orders"
                    className={`w-fit break-all rounded font-medium underline underline-offset-4 ${ui.focus}`}
                  >
                    #{order.id.slice(0, 8)}
                  </Link>
                  <span className={`text-sm ${ui.muted}`}>
                    {new Date(order.created_at).toLocaleDateString("en-GB")}
                  </span>
                  <span className="whitespace-nowrap font-medium">
                    {formatCurrency(order.total)}
                  </span>
                  <span
                    className={`w-fit rounded-full border px-3 py-1 text-sm capitalize ${
                      order.status.toLowerCase() === "paid"
                        ? "border-[#C5D9CC] bg-[#EDF5EF] text-[#28563B]"
                        : "border-[#E5E0DA] bg-[#FAFAFA] text-[#514A45]"
                    }`}
                  >
                    {order.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        </section>
      )}

      {siteMode && filterOnboardingTasks(tasks, siteMode).length > 0 && !store.onboarding_completed && (
        <section className={`${ui.panel} mt-6 p-5 sm:p-6`}>
          <div className="mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-[#141312]" />
            <h2 className={ui.subheading}>Set up your {w.site}</h2>
          </div>
          <OnboardingChecklist
            tasks={tasks}
            isSiteMode={siteMode}
            onToggle={handleToggleTask}
          />
        </section>
      )}
    </div>
  );
}
