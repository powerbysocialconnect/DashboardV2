/**
 * Server-only transactional emails for PixeoCommerce Stalls orders:
 * - Buyer receipt (with private /stall-order/<id>?token=... link, never paid=1)
 * - Seller new-order alert (linking to /dashboard/stall/orders)
 * - Buyer posted/shipped notice (with carrier & tracking)
 * - Buyer refunded notice (full or partial)
 *
 * Every function swallows and logs errors (without ever logging raw buyer tokens)
 * so a mail failure can never fail a webhook or seller order update.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildTrackingUrl } from "@/lib/commerce/carriers";
import {
  addressLines,
  renderMerchantAlert,
  renderOrderConfirmation,
  renderRefunded,
  renderShipped,
  safeEmail,
  shortOrderNumber,
  type AddressInput,
  type EmailItem,
  type EmailStoreBrand,
  type RenderedEmail,
} from "@/lib/email/render";
import { sendResendEmail, type ResendSendResult } from "@/lib/email/resend";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { getThemeByCode } from "@/lib/themes/registry";
import { absolutizeLogoUrl, resolveStallLogoUrl } from "./logo";
import { deriveOrderBuyerToken, verifyBuyerAccessTokenHash } from "./moneyRules";

export type StallEmailSender = (input: {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}) => Promise<ResendSendResult>;

export interface StallOrderEmailDeps {
  sendEmail?: StallEmailSender;
  getBuyerToken?: (admin: SupabaseClient, orderId: string) => Promise<string | null>;
  getStallOrigin?: (admin: SupabaseClient, store: { id: string; subdomain: string }) => Promise<string | null>;
  /** Override retry delay in unit tests (defaults to [250, 750] ms). */
  retryDelaysMs?: number[];
}

interface StallProductRow {
  product_id?: string | null;
  name?: string | null;
  quantity?: number | null;
  price?: number | null;
  digital?: boolean | null;
  meta?: string | null;
  variant_label?: string | null;
  image_url?: string | null;
  image?: string | null;
}

function appBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  const root = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  return `https://dashboard.${root}`;
}

function fromHeader(brandName: string): string {
  const address = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
  const cleanName = brandName.replace(/["<>\r\n\\]/g, "").trim() || "PixeoCommerce";
  return `"${cleanName}" <${address}>`;
}

async function getVerifiedDerivedOrderBuyerToken(
  admin: SupabaseClient,
  orderId: string
): Promise<string | null> {
  const candidate = deriveOrderBuyerToken(orderId);
  if (!candidate) return null;
  const { data } = await admin
    .from("stall_order_tokens")
    .select("token_hash")
    .eq("order_id", orderId)
    .maybeSingle();
  if (!data?.token_hash) return null;
  return verifyBuyerAccessTokenHash(candidate, data.token_hash) ? candidate : null;
}

export function buildStallOrderStatusUrl(input: {
  stallOrigin: string | null;
  orderId: string;
  buyerToken: string | null;
  rootDomain?: string;
}): string {
  if (input.stallOrigin && input.buyerToken) {
    const base = input.stallOrigin.replace(/\/+$/, "");
    return `${base}/stall-order/${encodeURIComponent(input.orderId)}?token=${encodeURIComponent(input.buyerToken)}`;
  }
  return buildBuyerPagesUrl(`/buying/orders/${encodeURIComponent(input.orderId)}`, null, {
    rootDomain: input.rootDomain,
  });
}

function mapStallEmailItems(products: unknown): { items: EmailItem[]; hasDigital: boolean } {
  const rows = Array.isArray(products) ? (products as StallProductRow[]) : [];
  let hasDigital = false;
  const items: EmailItem[] = rows.map((row) => {
    const qty = Math.max(1, Number(row.quantity || 1));
    const unitPrice = Number(row.price || 0);
    if (row.digital) hasDigital = true;
    const variant =
      (typeof row.variant_label === "string" && row.variant_label.trim()) ||
      (typeof row.meta === "string" && row.meta.trim()) ||
      null;
    return {
      name: String(row.name || "Item"),
      variant,
      quantity: qty,
      lineTotal: unitPrice * qty,
      imageUrl: row.image_url || row.image || null,
    };
  });
  return { items, hasDigital };
}

/**
 * Resolves a stall's display name for emails (header, intro, Stall information, From header).
 * Prefers the theme display name when stores.name is empty or matches the slug; falls back to slug only if unset.
 */
export function resolveStallDisplayName(
  storeName: string | null | undefined,
  subdomain: string | null | undefined,
  themeSettings?: unknown,
  fallback = "Your stall"
): string {
  const cleanName = String(storeName || "").trim();
  const cleanSlug = String(subdomain || "").trim();
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  const isSlugLike = Boolean(cleanName && cleanSlug && norm(cleanName) === norm(cleanSlug));

  const sections =
    themeSettings && typeof themeSettings === "object"
      ? ((themeSettings as { sections?: Record<string, Record<string, unknown> | undefined> }).sections ?? null)
      : null;
  const headerName = String(sections?.header?.stallName ?? "").trim();
  const profileName = String(sections?.profile?.stallName ?? "").trim();
  const themeDisplayName = headerName || profileName;

  if (cleanName && !isSlugLike) return cleanName;
  if (themeDisplayName) return themeDisplayName;
  return cleanName || cleanSlug || fallback;
}

async function loadStallBrandAndOwner(
  admin: SupabaseClient,
  storeId: string,
  deps?: StallOrderEmailDeps
): Promise<{ brand: EmailStoreBrand; ownerEmail: string | null; stallOrigin: string | null }> {
  const { data: store } = await admin
    .from("stores")
    .select("id, name, subdomain, logo_url, contact_email, owner_id, custom_storefront_url, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();

  let themeCode: string | null = null;
  let themeSettings: unknown = null;
  try {
    const { data: config } = await admin
      .from("store_theme_configs")
      .select("theme_code, theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();
    themeCode = typeof config?.theme_code === "string" ? config.theme_code : null;
    themeSettings = config?.theme_settings ?? null;
  } catch {
    themeCode = null;
    themeSettings = null;
  }

  let ownerEmail: string | null = null;
  if (store?.owner_id) {
    try {
      const { data: profile } = await admin
        .from("profiles")
        .select("email")
        .eq("id", store.owner_id)
        .maybeSingle();
      ownerEmail = safeEmail(profile?.email);
    } catch {
      ownerEmail = null;
    }
    if (!ownerEmail) {
      try {
        const { data: authData } = await admin.auth.admin.getUserById(store.owner_id);
        ownerEmail = safeEmail(authData?.user?.email);
      } catch {
        ownerEmail = null;
      }
    }
  }

  let stallOrigin: string | null = null;
  // Never use custom_storefront_url (which may point to a headless site with no /stall-order route)
  // for private order links containing a buyer token. Use only the verified primary domain or subdomain.
  if (store?.subdomain) {
    try {
      stallOrigin = deps?.getStallOrigin
        ? await deps.getStallOrigin(admin, { id: store.id, subdomain: store.subdomain })
        : await getPrimaryStoreOrigin(admin, { id: store.id, subdomain: store.subdomain });
    } catch {
      const root = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com").replace(/\/+$/, "");
      stallOrigin = `https://${store.subdomain}.${root}`;
    }
  }

  const profileSections =
    themeSettings && typeof themeSettings === "object"
      ? ((themeSettings as { sections?: Record<string, Record<string, unknown> | undefined> }).sections ?? null)
      : null;
  const profileAvatar = typeof profileSections?.profile?.avatarImage === "string" ? profileSections.profile.avatarImage : null;
  let sampleAvatar: string | null = null;
  if (themeCode) {
    try {
      const themeDef = getThemeByCode(themeCode);
      const avatarField = themeDef?.editableSections
        ?.find((s) => s.id === "profile")
        ?.fields.find((f) => f.key === "avatarImage");
      if (avatarField && typeof avatarField.defaultValue === "string") {
        sampleAvatar = avatarField.defaultValue;
      }
    } catch {
      sampleAvatar = null;
    }
  }
  const resolvedLogo = absolutizeLogoUrl(
    resolveStallLogoUrl({
      profileAvatar,
      sampleAvatar,
      storeLogoUrl: store?.logo_url,
      isSample: false,
    }),
    stallOrigin
  );

  // Never expose the owner's private login email to buyers; only use the public store contact_email.
  const brand: EmailStoreBrand = {
    name: resolveStallDisplayName(store?.name, store?.subdomain, themeSettings, store?.stall_upgrade ? "Your store" : "Your stall"),
    logoUrl: resolvedLogo,
    accent: null,
    helpEmail: safeEmail(store?.contact_email),
    storefrontUrl: stallOrigin,
    policies: [],
    showPlatformBadge: true,
    isStall: !store?.stall_upgrade,
  };

  return { brand, ownerEmail, stallOrigin };
}

function isRetryableSendResult(result: ResendSendResult): boolean {
  if (result.ok) return false;
  if (typeof result.retryable === "boolean") return result.retryable;
  if (typeof result.status === "number") return result.status === 429 || result.status >= 500;
  if (!result.error) return false;
  return /\b(timeout|timed out|abort|network|econnreset|enotfound|fetch failed)\b/i.test(result.error);
}

async function deliver(
  label: string,
  rendered: RenderedEmail,
  opts: { to: string; brandName: string; idempotencyKey: string },
  deps?: StallOrderEmailDeps
): Promise<ResendSendResult> {
  const sender = deps?.sendEmail ?? sendResendEmail;
  const delays = deps?.retryDelaysMs ?? [250, 750];
  let lastResult: ResendSendResult = { ok: false, error: "Not attempted" };
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      lastResult = await sender({
        to: opts.to,
        from: fromHeader(opts.brandName),
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: opts.idempotencyKey,
      });
    } catch (err) {
      lastResult = { ok: false, error: err instanceof Error ? err.message : "Network error", retryable: true };
    }
    if (lastResult.ok) return lastResult;
    if (attempt < delays.length && isRetryableSendResult(lastResult)) {
      const waitMs = delays[attempt];
      if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }
    break;
  }
  console.error(`[stall-email] ${label} failed (${opts.idempotencyKey}):`, lastResult.error);
  return lastResult;
}

/**
 * Send buyer receipt and seller new-order alert for a paid stall order.
 * Safe to invoke on webhook retry: uses deterministic idempotency keys per order.
 */
export async function sendStallNewOrderEmails(
  admin: SupabaseClient,
  input: {
    orderId: string;
    buyerEmail?: string | null;
    buyerName?: string | null;
  },
  deps?: StallOrderEmailDeps
): Promise<{ ok: boolean; buyerSent: boolean; sellerSent: boolean }> {
  try {
    const { data: order } = await admin
      .from("orders")
      .select(
        "id, store_id, created_at, status, payment_status, payout_status, currency, subtotal, discount_amount, discount_minor, shipping_cost, buyer_protection_fee_minor, tax_minor, total, products, address, shipping_service_name"
      )
      .eq("id", input.orderId)
      .maybeSingle();

    if (!order || order.payment_status !== "paid" || order.payout_status === "refunded") {
      return { ok: true, buyerSent: false, sellerSent: false };
    }

    const [{ brand, ownerEmail, stallOrigin }, buyerToken] = await Promise.all([
      loadStallBrandAndOwner(admin, order.store_id, deps),
      (deps?.getBuyerToken ?? getVerifiedDerivedOrderBuyerToken)(admin, order.id).catch(() => null),
    ]);

    const { items, hasDigital } = mapStallEmailItems(order.products);
    const orderNumber = shortOrderNumber(order.id);
    const currency = String(order.currency || "GBP").toUpperCase();
    const addr = (order.address && typeof order.address === "object" ? order.address : null) as
      | (AddressInput & { name?: string | null; email?: string | null })
      | null;
    const customerName = input.buyerName || addr?.name || null;
    const buyerEmail = safeEmail(input.buyerEmail) || safeEmail(addr?.email);
    const subtotal = order.subtotal != null ? Number(order.subtotal) : null;
    const discountAmount =
      order.discount_minor != null
        ? Number(order.discount_minor) / 100
        : order.discount_amount != null
        ? Number(order.discount_amount)
        : 0;
    const shippingCost = order.shipping_cost != null ? Number(order.shipping_cost) : 0;
    const buyerProtectionFee =
      order.buyer_protection_fee_minor != null ? Number(order.buyer_protection_fee_minor) / 100 : 0;
    const tax = order.tax_minor != null ? Number(order.tax_minor) / 100 : 0;
    const total = Number(order.total || 0);
    const statusUrl = buildStallOrderStatusUrl({
      stallOrigin,
      orderId: order.id,
      buyerToken,
    });
    const digitalNotice = hasDigital
      ? "Open your order link below to download your file anytime."
      : null;

    let buyerSent = false;
    let sellerSent = false;
    const sends: Promise<void>[] = [];

    if (buyerEmail) {
      sends.push(
        deliver(
          "buyer receipt",
          renderOrderConfirmation({
            brand,
            orderNumber,
            orderedAt: order.created_at,
            customerName,
            currency,
            items,
            subtotal,
            discountAmount,
            shippingCost,
            buyerProtectionFee,
            tax,
            total,
            shippingAddress: addressLines(customerName, addr),
            billingAddress: null,
            payment: "Card",
            estimate: null,
            statusUrl,
            digitalNotice,
          }),
          {
            to: buyerEmail,
            brandName: brand.name,
            idempotencyKey: `stall-order-confirm/${order.id}`,
          },
          deps
        ).then((res) => {
          buyerSent = res.ok;
        })
      );
    }

    const sellerAlert = renderMerchantAlert({
      brand,
      orderNumber,
      orderedAt: order.created_at,
      customerName,
      customerEmail: buyerEmail,
      currency,
      items,
      deliveryMethod: order.shipping_service_name || null,
      customerNote: null,
      total,
      dashboardUrl: `${appBaseUrl()}/dashboard/stall/orders`,
    });

    if (ownerEmail) {
      sends.push(
        deliver(
          "seller alert",
          sellerAlert,
          {
            to: ownerEmail,
            brandName: brand.name,
            idempotencyKey: `stall-merchant-alert/${order.id}`,
          },
          deps
        ).then((res) => {
          sellerSent = res.ok;
        })
      );
    }

    await Promise.allSettled(sends);
    return { ok: true, buyerSent, sellerSent };
  } catch (err) {
    console.error("[stall-email] new order email error:", input.orderId, err instanceof Error ? err.message : "unknown");
    return { ok: false, buyerSent: false, sellerSent: false };
  }
}

export async function sendStallOrderShippedEmail(
  admin: SupabaseClient,
  orderId: string,
  deps?: StallOrderEmailDeps
): Promise<boolean> {
  try {
    const { data: order } = await admin
      .from("orders")
      .select(
        "id, store_id, created_at, fulfilled_at, currency, products, address, shipping_carrier, shipping_service_name, tracking_number"
      )
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return false;

    const addr = (order.address && typeof order.address === "object" ? order.address : null) as
      | (AddressInput & { name?: string | null; email?: string | null })
      | null;
    const to = safeEmail(addr?.email);
    if (!to) return false;

    const [{ brand, stallOrigin }, buyerToken] = await Promise.all([
      loadStallBrandAndOwner(admin, order.store_id, deps),
      (deps?.getBuyerToken ?? getVerifiedDerivedOrderBuyerToken)(admin, order.id).catch(() => null),
    ]);
    const { items } = mapStallEmailItems(order.products);
    const trackingUrl = buildTrackingUrl(order.shipping_carrier, order.tracking_number);
    const statusUrl = buildStallOrderStatusUrl({
      stallOrigin,
      orderId: order.id,
      buyerToken,
    });

    const res = await deliver(
      "shipped notice",
      renderShipped({
        brand,
        orderNumber: shortOrderNumber(order.id),
        orderedAt: order.created_at,
        shippedAt: order.fulfilled_at || new Date().toISOString(),
        currency: String(order.currency || "GBP").toUpperCase(),
        items,
        shippingAddress: addressLines(addr?.name, addr),
        carrier: order.shipping_carrier || null,
        deliveryMethod: order.shipping_service_name || null,
        trackingNumber: order.tracking_number || null,
        trackingUrl,
        estimate: null,
        statusUrl,
      }),
      {
        to,
        brandName: brand.name,
        idempotencyKey: `stall-order-shipped/${order.id}/${encodeURIComponent(order.tracking_number || "none").slice(0, 60)}`,
      },
      deps
    );
    return res.ok;
  } catch (err) {
    console.error("[stall-email] shipped email error:", orderId, err instanceof Error ? err.message : "unknown");
    return false;
  }
}

export async function sendStallOrderRefundedEmail(
  admin: SupabaseClient,
  input: { orderId: string; refundAmount: number; refundId?: string | null },
  deps?: StallOrderEmailDeps
): Promise<boolean> {
  try {
    const { data: order } = await admin
      .from("orders")
      .select("id, store_id, currency, total, refunded_amount, address")
      .eq("id", input.orderId)
      .maybeSingle();
    if (!order) return false;

    const addr = (order.address && typeof order.address === "object" ? order.address : null) as
      | { email?: string | null }
      | null;
    const to = safeEmail(addr?.email);
    if (!to) return false;

    const [{ brand, stallOrigin }, buyerToken] = await Promise.all([
      loadStallBrandAndOwner(admin, order.store_id, deps),
      (deps?.getBuyerToken ?? getVerifiedDerivedOrderBuyerToken)(admin, order.id).catch(() => null),
    ]);
    const isFullRefund = Number(order.refunded_amount ?? input.refundAmount) >= Number(order.total || 0);
    const statusUrl = buildStallOrderStatusUrl({
      stallOrigin,
      orderId: order.id,
      buyerToken,
    });

    const res = await deliver(
      "refunded notice",
      renderRefunded({
        brand,
        orderNumber: shortOrderNumber(order.id),
        currency: String(order.currency || "GBP").toUpperCase(),
        refundAmount: input.refundAmount,
        isFullRefund,
        statusUrl,
      }),
      {
        to,
        brandName: brand.name,
        idempotencyKey: `stall-order-refunded/${order.id}/full`,
      },
      deps
    );
    return res.ok;
  } catch (err) {
    console.error("[stall-email] refunded email error:", input.orderId, err instanceof Error ? err.message : "unknown");
    return false;
  }
}
