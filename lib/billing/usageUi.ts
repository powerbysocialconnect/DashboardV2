// Pure helpers for the usage meters and plan-limit messages in the owner dashboard.
// Shape comes from GET /api/dashboard/stores/[id]/usage (Task O2).

export interface UsageMetric {
  used: number
  /** null = unlimited. */
  limit: number | null
  /** Bandwidth only: usage is estimated from page weight, not measured. */
  estimated?: boolean
}

export interface StoreUsage {
  products: UsageMetric
  pages: UsageMetric
  storageMb: UsageMetric
  bandwidthGb: UsageMetric
  /** Display name of the plan these limits belong to, when the server sends it. */
  plan?: string
}

export type MeterKey = "products" | "pages" | "storageMb" | "bandwidthGb"
export type MeterAlert = "none" | "warn" | "limit"

export const METER_LABEL: Record<MeterKey, string> = {
  products: "products",
  pages: "pages",
  storageMb: "storage",
  bandwidthGb: "bandwidth",
}

/** Extra traffic packs (one-time, current calendar month only). */
export const TRAFFIC_PACK_OPTIONS = [
  { slug: "traffic-25gb", gb: 25, priceGbp: 5 },
  { slug: "traffic-100gb", gb: 100, priceGbp: 15 },
  { slug: "traffic-250gb", gb: 250, priceGbp: 30 },
] as const

export type TrafficPackSlug = (typeof TRAFFIC_PACK_OPTIONS)[number]["slug"]

export function percentUsed(metric: UsageMetric): number | null {
  if (metric.limit === null || metric.limit <= 0) return null
  return Math.round((metric.used / metric.limit) * 100)
}

/** 80% -> warn, 100% -> limit. Unlimited metrics never alert. */
export function meterAlert(metric: UsageMetric): MeterAlert {
  const pct = percentUsed(metric)
  if (pct === null) return "none"
  if (pct >= 100) return "limit"
  if (pct >= 80) return "warn"
  return "none"
}

/** Meters worth showing: a website has no shop, so no Products; unlimited pages still show as a plain count. */
export function visibleMeters(usage: StoreUsage, isWebsite = false): MeterKey[] {
  const keys: MeterKey[] = ["products", "pages", "storageMb", "bandwidthGb"]
  return keys.filter((key) => key !== "products" || (!isWebsite && usage.products.limit !== 0))
}

export function formatAmount(key: MeterKey, value: number): string {
  if (key === "storageMb") return value >= 1000 ? `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)} GB` : `${Math.round(value)} MB`
  if (key === "bandwidthGb") return `${Number.isInteger(value) ? value : value.toFixed(1)} GB`
  return String(Math.round(value))
}

export function alertCopy(key: MeterKey, pct: number, plan?: string): string {
  const shown = Math.min(pct, 999)
  return `You've used ${shown}% of your ${METER_LABEL[key]}${plan ? ` on ${plan}` : ""}.`
}

export interface MeterAlertItem {
  key: MeterKey
  level: Exclude<MeterAlert, "none">
  pct: number
  message: string
}

/** Banners to show, worst first. */
export function alertsFor(usage: StoreUsage, isWebsite = false): MeterAlertItem[] {
  const out: MeterAlertItem[] = []
  for (const key of visibleMeters(usage, isWebsite)) {
    const level = meterAlert(usage[key])
    const pct = percentUsed(usage[key])
    if (level !== "none" && pct !== null) out.push({ key, level, pct, message: alertCopy(key, pct, usage.plan) })
  }
  return out.sort((a, b) => Number(b.level === "limit") - Number(a.level === "limit") || b.pct - a.pct)
}

/** Tolerates a partly filled response (a missing metric becomes unlimited) so the UI never crashes on shape drift. */
export function parseUsage(body: unknown): StoreUsage | null {
  if (!body || typeof body !== "object") return null
  const raw = body as Record<string, unknown>
  const metric = (value: unknown): UsageMetric | null => {
    if (!value || typeof value !== "object") return null
    const v = value as Record<string, unknown>
    if (typeof v.used !== "number") return null
    return { used: v.used, limit: typeof v.limit === "number" ? v.limit : null, ...(v.estimated ? { estimated: true } : {}) }
  }
  const products = metric(raw.products)
  const pages = metric(raw.pages)
  const storageMb = metric(raw.storageMb)
  const bandwidthGb = metric(raw.bandwidthGb)
  if (!products || !pages || !storageMb || !bandwidthGb) return null
  return { products, pages, storageMb, bandwidthGb: { ...bandwidthGb, estimated: true }, plan: typeof raw.plan === "string" ? raw.plan : undefined }
}

/** Message for a create/upload refused with 403 { code: "plan_limit", limit, used, plan }. */
export function planLimitMessage(thing: "products" | "pages" | "storage", info: { limit?: number; plan?: string } = {}): string {
  const limit = typeof info.limit === "number" ? ` (${info.limit})` : ""
  const plan = info.plan ? ` on ${info.plan}` : ""
  return `You've reached your ${thing} limit${limit}${plan}. Upgrade your plan to add more. Nothing you already have is removed.`
}

/** True when an error from a create call is the server's plan limit refusal. */
export function isPlanLimitError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  const code = typeof error === "object" && error ? (error as { code?: unknown }).code : undefined
  return code === "plan_limit" || /plan_limit|QUOTA_EXCEEDED/.test(text)
}
