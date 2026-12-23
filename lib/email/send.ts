/**
 * Server-only: gathers order and store data for the transactional emails and sends them.
 * Every exported function swallows and logs its own errors, so an email problem
 * can never fail an order, webhook or fulfilment update.
 */
import { normalizeOrderNote } from "@/lib/orders/orderNote";
import { storeHasReviews } from "@/lib/reviews/plan";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { sendResendEmail, type ResendSendResult } from "@/lib/email/resend";
import {
  addressLines,
  renderCancelled,
  renderDelivered,
  renderMerchantAlert,
  renderOrderConfirmation,
  renderRefunded,
  renderReviewRequest,
  renderShipped,
  renderTrackingUpdated,
  renderWelcome,
  safeEmail,
  shortOrderNumber,
  type AddressInput,
  type EmailItem,
  type EmailStoreBrand,
  type RenderedEmail,
} from "@/lib/email/render";
import { getThemeByCode } from "@/lib/themes/registry";
import { isStallStore } from "@/lib/stalls/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "@/lib/themes/validateThemeConfig";
import type { ThemeConfigData } from "@/lib/themes/types";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { absolutizeLogoUrl, resolveStallLogoUrl } from "@/lib/stalls/logo";
import { resolveStallDisplayName } from "@/lib/stalls/orderEmails";

const STRIPE_LOOKUP = { timeout: 4000, maxNetworkRetries: 0 };

const dashboardBase = () => process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com";

/** Order snapshot line as written to orders.products by the Stripe webhook. */
export interface OrderProductSnapshot {
  product_id?: string | null;
  variant_id?: string | null;
  quantity: number;
  price: number;
  name: string;
  image?: string | null;
}

async function optional<T>(label: string, task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch (err) {
    console.warn(`[email] ${label} lookup failed:`, err instanceof Error ? err.message : err);
    return null;
  }
}

async function deliver(
  label: string,
  email: RenderedEmail,
  opts: { to: string; fromName: string; idempotencyKey: string }
): Promise<ResendSendResult> {
  const address = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
  const fromName = opts.fromName.replace(/["<>\r\n\\]/g, "").trim() || "PixeoCommerce";
  const result = await sendResendEmail({
    to: opts.to,
    from: `"${fromName}" <${address}>`,
    subject: email.subject,
    html: email.html,
    text: email.text,
    idempotencyKey: opts.idempotencyKey,
  });
  if (!result.ok) {
    console.error(`[email] ${label} failed (${opts.idempotencyKey}):`, result.error);
  }
  return result;
}

/**
 * Shop identity comes from what the store signed up with. The help address is the
 * owner's sign-up (auth) email, with stores.contact_email only as a backup.
 * The auth email is read server-side and used for nothing else.
 */
async function loadStoreBrand(admin: SupabaseClient, storeId: string) {
  const { data: store, error } = await admin
    .from("stores")
    .select("id, name, subdomain, logo_url, contact_email, owner_id, custom_storefront_url, current_plan_name, branding, lane")
    .eq("id", storeId)
    .maybeSingle();
  if (error) console.warn("[email] store lookup failed:", error.message);

  const signupEmail = store?.owner_id
    ? await optional("owner", async () => {
        const { data, error: userError } = await admin.auth.admin.getUserById(store.owner_id);
        if (userError) throw userError;
        return safeEmail(data.user?.email);
      })
    : null;

  let storedThemeCode: string | null = null;
  let storedThemeSettings: unknown = null;
  const accent = await optional("theme", async () => {
    const { data: config } = await admin
      .from("store_theme_configs")
      .select("theme_code, theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();
    storedThemeCode = typeof config?.theme_code === "string" ? config.theme_code : null;
    storedThemeSettings = config?.theme_settings ?? null;
    const theme = getThemeByCode(config?.theme_code || "core") || getThemeByCode("core");
    if (!theme) return null;
    const stored = config?.theme_settings as ThemeConfigData | null | undefined;
    const sanitized = stored
      ? sanitizeStoredConfig(theme, { tokens: stored.tokens, sections: stored.sections })
      : null;
    return String(mergeThemeConfigWithDefaults(theme, sanitized).tokens.accent || "") || null;
  });

  const storefrontUrl = store?.subdomain
    ? store.custom_storefront_url ||
      (await optional("storefront", () => getPrimaryStoreOrigin(admin, store)))
    : null;

  const policies = storefrontUrl && !store?.custom_storefront_url
    ? await optional("policy pages", async () => {
        const { data } = await admin
          .from("store_pages")
          .select("title, slug")
          .eq("store_id", storeId)
          .eq("is_published", true)
          .order("nav_order", { ascending: true });
        return (data || [])
          .filter((page) => /privacy|terms|refund|return|shipping|delivery/i.test(page.slug))
          .slice(0, 4)
          .map((page) => ({ label: String(page.title), url: `${storefrontUrl}/${page.slug}` }));
      })
    : null;

  const isStall = isStallStore(store);
  let resolvedLogoUrl: string | null | undefined = store?.logo_url;
  if (isStall) {
    const sections =
      storedThemeSettings && typeof storedThemeSettings === "object"
        ? ((storedThemeSettings as { sections?: Record<string, Record<string, unknown> | undefined> }).sections ?? null)
        : null;
    const profileAvatar = typeof sections?.profile?.avatarImage === "string" ? sections.profile.avatarImage : null;
    const themeDef = storedThemeCode ? getThemeByCode(storedThemeCode) : null;
    const avatarField = themeDef?.editableSections
      ?.find((s) => s.id === "profile")
      ?.fields.find((f) => f.key === "avatarImage");
    const sampleAvatar = avatarField && typeof avatarField.defaultValue === "string" ? avatarField.defaultValue : null;
    resolvedLogoUrl = absolutizeLogoUrl(
      resolveStallLogoUrl({
        profileAvatar,
        sampleAvatar,
        storeLogoUrl: store?.logo_url,
        isSample: false,
      }),
      storefrontUrl
    );
  }
  const brand: EmailStoreBrand = {
    name: isStall
      ? resolveStallDisplayName(store?.name, store?.subdomain, storedThemeSettings)
      : store?.name || (store && isSiteModeStore(store) ? "Your website" : "Your store"),
    logoUrl: resolvedLogoUrl,
    accent,
    helpEmail: signupEmail || safeEmail(store?.contact_email),
    storefrontUrl,
    policies: policies || [],
    showPlatformBadge: true,
    isStall,
  };
  return { brand, ownerId: (store?.owner_id as string | undefined) ?? null, isStall };
}

/** Splits the Stripe line name ("Tee - Black / M") back into product name and variant. */
async function toEmailItems(admin: SupabaseClient, products: OrderProductSnapshot[]): Promise<EmailItem[]> {
  const variantIds = [...new Set(products.map((p) => p.variant_id).filter((id): id is string => Boolean(id)))];
  const labels = new Map<string, { options: string; sku: string | null }>();
  if (variantIds.length) {
    await optional("variant", async () => {
      const { data, error } = await admin
        .from("product_variants")
        .select("id, sku, product_variant_options(product_option_values(value))")
        .in("id", variantIds);
      if (error) throw error;
      for (const row of (data || []) as any[]) {
        const options = (row.product_variant_options || [])
          .map((o: any) => o.product_option_values?.value)
          .filter(Boolean)
          .join(" / ");
        labels.set(row.id, { options, sku: row.sku });
      }
    });
  }

  return products.map((product) => {
    const label = product.variant_id ? labels.get(product.variant_id) : undefined;
    let name = product.name || "Item";
    let variant: string | null = label?.options || null;
    if (variant && name.endsWith(` - ${variant}`)) {
      name = name.slice(0, -(variant.length + 3));
    } else if (!variant && label?.sku && name.endsWith(` (${label.sku})`)) {
      name = name.slice(0, -(label.sku.length + 3));
      variant = label.sku;
    } else {
      // The option order differs from the name: the name already carries the variant.
      variant = null;
    }
    return {
      name,
      variant,
      quantity: product.quantity,
      lineTotal: Number(product.price) || 0,
      imageUrl: product.image,
    };
  });
}

/** Orders without a products snapshot fall back to their order_items rows. */
async function orderItemsSnapshot(admin: SupabaseClient, orderId: string): Promise<OrderProductSnapshot[]> {
  const rows = await optional("order items", async () => {
    const { data, error } = await admin
      .from("order_items")
      .select("product_id, variant_id, quantity, price, total_price, products(name, image_urls)")
      .eq("order_id", orderId);
    if (error) throw error;
    return data as any[];
  });
  return (rows || []).map((row) => ({
    product_id: row.product_id,
    variant_id: row.variant_id,
    quantity: row.quantity,
    price: row.total_price ?? row.price * row.quantity,
    name: row.products?.name || "Item",
    image: row.products?.image_urls?.[0] ?? null,
  }));
}

async function shippingChoice(stripe: Stripe, session: Stripe.Checkout.Session, stripeAccount?: string) {
  let method: string | null = session.metadata?.shipping_method || null;
  const estimate = formatEstimate(session.metadata?.delivery_estimate);
  const rate = session.shipping_cost?.shipping_rate;
  if (!method && rate) {
    method = await optional("shipping rate", async () => {
      const full =
        typeof rate === "string"
          ? await stripe.shippingRates.retrieve(rate, {}, { ...STRIPE_LOOKUP, stripeAccount })
          : rate;
      return full.display_name;
    });
  }
  return { method, estimate };
}

function formatEstimate(value?: string | null): string | null {
  const text = value?.trim();
  if (!text) return null;
  return /^\d+(\s*[-–]\s*\d+)?$/.test(text) ? `${text} ${text === "1" ? "day" : "days"}` : text;
}

const titleCase = (value: string) =>
  value.split(/[_\s]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

/** Card brand and last four from the PaymentIntent on the connected account; "Card" if unavailable. */
async function paymentLabel(
  stripe: Stripe,
  paymentIntentId: string | null,
  stripeAccount?: string
): Promise<string | null> {
  if (!paymentIntentId) return null;
  const label = await optional("payment method", async () => {
    const intent = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ["latest_charge"] },
      { ...STRIPE_LOOKUP, stripeAccount }
    );
    const charge = intent.latest_charge;
    const details = typeof charge === "object" ? charge?.payment_method_details : null;
    if (!details) return null;
    if (details.type !== "card") return titleCase(details.type);
    const card = details.card;
    return card?.last4 ? `${titleCase(card.brand || "card")} ending in ${card.last4}` : null;
  });
  return label || "Card";
}

export async function sendNewOrderEmails(opts: {
  admin: SupabaseClient;
  stripe: Stripe;
  session: Stripe.Checkout.Session;
  stripeAccount?: string;
  storeId: string;
  orderId: string;
  paymentIntentId: string | null;
  currency: string;
  subtotal: number | null;
  shippingCost: number | null;
  discountAmount: number | null;
  tax: number | null;
  total: number;
  products: OrderProductSnapshot[];
}): Promise<void> {
  try {
    const { admin, session, orderId, currency, total } = opts;
    const [{ brand, ownerId, isStall }, items, shipping, payment, orderRow] = await Promise.all([
      loadStoreBrand(admin, opts.storeId),
      toEmailItems(admin, opts.products),
      shippingChoice(opts.stripe, session, opts.stripeAccount),
      paymentLabel(opts.stripe, opts.paymentIntentId, opts.stripeAccount),
      optional("order date", async () => {
        const { data } = await admin.from("orders").select("created_at, status_token").eq("id", orderId).maybeSingle();
        return data;
      }),
    ]);

    const orderNumber = shortOrderNumber(orderId);
    const orderedAt: string = orderRow?.created_at || new Date().toISOString();
    const statusUrl =
      brand.storefrontUrl && orderRow?.status_token
        ? `${brand.storefrontUrl.replace(/\/$/, "")}/orders/${orderRow.status_token}`
        : null;
    const customer = session.customer_details;
    const customerName = customer?.name || session.metadata?.customer_name || null;
    const shopperEmail = safeEmail(customer?.email);
    const shippingDetails = session.shipping_details;

    const sends: Promise<unknown>[] = [];

    if (shopperEmail) {
      sends.push(
        deliver(
          "shopper confirmation",
          renderOrderConfirmation({
            brand,
            orderNumber,
            orderedAt,
            customerName,
            currency,
            items,
            subtotal: opts.subtotal,
            shippingCost: opts.shippingCost,
            discountAmount: opts.discountAmount,
            tax: opts.tax,
            total,
            shippingAddress: addressLines(shippingDetails?.name, shippingDetails?.address as AddressInput),
            billingAddress: addressLines(customer?.name, customer?.address as AddressInput),
            payment,
            estimate: shipping.estimate,
            statusUrl,
          }),
          { to: shopperEmail, fromName: brand.name, idempotencyKey: `order-confirm/${orderId}` }
        )
      );
    }

    const ownerEmail = ownerId
      ? await optional("merchant recipient", async () => {
          const { data } = await admin.from("profiles").select("email").eq("id", ownerId).maybeSingle();
          return safeEmail(data?.email);
        })
      : null;
    const alert = renderMerchantAlert({
      brand,
      orderNumber,
      orderedAt,
      customerName,
      customerEmail: shopperEmail,
      currency,
      items,
      deliveryMethod: shipping.method,
      customerNote: normalizeOrderNote(session.metadata?.order_note),
      total,
      dashboardUrl: `${dashboardBase()}${isStall ? "/dashboard/stall/orders" : "/dashboard/orders"}`,
    });
    if (ownerEmail) {
      sends.push(
        deliver("merchant alert", alert, {
          to: ownerEmail,
          fromName: brand.name,
          idempotencyKey: `merchant-alert/${orderId}`,
        })
      );
    }
    const adminEmail = safeEmail(process.env.ADMIN_NOTIFICATION_EMAIL);
    if (adminEmail && adminEmail.toLowerCase() !== ownerEmail?.toLowerCase()) {
      sends.push(
        deliver("admin alert", alert, {
          to: adminEmail,
          fromName: brand.name,
          idempotencyKey: `admin-alert/${orderId}`,
        })
      );
    }

    await Promise.allSettled(sends);
  } catch (err) {
    console.error(`[email] Order email dispatch error for order ${opts.orderId}:`, err);
  }
}

export async function sendOrderShippedEmail(opts: {
  admin: SupabaseClient;
  stripe: Stripe | null;
  orderId: string;
}): Promise<void> {
  const { admin, stripe, orderId } = opts;
  try {
    const { data: order, error } = await admin
      .from("orders")
      .select("*, customers!customer_id(name, email)")
      .eq("id", orderId)
      .single();
    if (error || !order) throw error || new Error("Order not found");

    const stripeAccount = await optional("connected account", async () => {
      const { data } = await admin.from("stores").select("stripe_account_id").eq("id", order.store_id).maybeSingle();
      return (data?.stripe_account_id as string | null) ?? null;
    });
    const session =
      stripe && order.stripe_session_id
        ? await optional("checkout session", () =>
            stripe.checkout.sessions.retrieve(
              order.stripe_session_id,
              {},
              { ...STRIPE_LOOKUP, stripeAccount: stripeAccount || undefined }
            )
          )
        : null;

    const customer = order.customers as { name?: string | null; email?: string | null } | null;
    const to = safeEmail(customer?.email) || safeEmail(session?.customer_details?.email);
    if (!to) {
      console.warn(`[email] shipped email skipped, no customer email for order ${orderId}`);
      return;
    }

    const snapshot: OrderProductSnapshot[] = Array.isArray(order.products) && order.products.length
      ? order.products
      : await orderItemsSnapshot(admin, orderId);
    const [{ brand }, items, shipping] = await Promise.all([
      loadStoreBrand(admin, order.store_id),
      toEmailItems(admin, snapshot),
      stripe && session
        ? shippingChoice(stripe, session, stripeAccount || undefined)
        : Promise.resolve({ method: null, estimate: null }),
    ]);

    await deliver(
      "shipped notice",
      renderShipped({
        brand,
        orderNumber: shortOrderNumber(orderId),
        orderedAt: order.created_at,
        shippedAt: order.fulfilled_at,
        currency: order.currency || "GBP",
        items,
        shippingAddress: addressLines(
          session?.shipping_details?.name || customer?.name,
          order.address as AddressInput | null
        ),
        carrier: order.shipping_carrier,
        deliveryMethod: shipping.method,
        trackingNumber: order.tracking_number,
        trackingUrl: order.tracking_url,
        estimate: shipping.estimate,
        statusUrl:
          brand.storefrontUrl && order.status_token
            ? `${brand.storefrontUrl.replace(/\/$/, "")}/orders/${order.status_token}`
            : null,
      }),
      {
        to,
        fromName: brand.name,
        idempotencyKey: `order-shipped/${orderId}/${encodeURIComponent(order.tracking_number || "none").slice(0, 80)}`,
      }
    );
  } catch (err) {
    console.error(`[email] Shipped email error for order ${orderId}:`, err instanceof Error ? err.message : err);
  }
}

export async function sendStoreReadyWelcomeEmail(opts: {
  admin: SupabaseClient;
  storeId: string;
  ownerId: string;
  storeName: string;
  subdomain?: string | null;
}): Promise<void> {
  try {
    const { data: profile } = await opts.admin.from("profiles").select("*").eq("id", opts.ownerId).maybeSingle();
    const to = safeEmail(profile?.email);
    if (!to) {
      console.warn(`[email] welcome skipped, no owner email for store ${opts.storeId}`);
      return;
    }
    const storefrontUrl = opts.subdomain
      ? await optional("storefront", () =>
          getPrimaryStoreOrigin(opts.admin, { id: opts.storeId, subdomain: opts.subdomain as string })
        )
      : null;
    const mode = await optional("site mode", async () => {
      const { data } = await opts.admin
        .from("stores")
        .select("current_plan_name, branding, lane")
        .eq("id", opts.storeId)
        .maybeSingle();
      return { isWebsite: isSiteModeStore(data), isStall: isStallStore(data) };
    });
    const isStall = Boolean(mode?.isStall);
    await deliver(
      "store-ready welcome",
      renderWelcome({
        storeName: opts.storeName,
        firstName: String(profile?.full_name || "").trim().split(/\s+/)[0] || null,
        dashboardUrl: `${dashboardBase()}${isStall ? "/dashboard/stall" : "/dashboard"}`,
        storefrontUrl,
        isWebsite: Boolean(mode?.isWebsite),
        isStall,
      }),
      { to, fromName: "PixeoCommerce", idempotencyKey: `store-welcome/${opts.storeId}/${opts.ownerId}` }
    );
  } catch (err) {
    console.error(`[email] Welcome email error for store ${opts.storeId}:`, err instanceof Error ? err.message : err);
  }
}

async function loadOrderForEmail(admin: SupabaseClient, orderId: string) {
  const { data: order, error } = await admin
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();
  if (error || !order) return null;

  const { data: customer } = order.customer_id
    ? await admin.from("customers").select("name, email").eq("id", order.customer_id).maybeSingle()
    : { data: null };
  const to = safeEmail(customer?.email);
  if (!to) return null;

  const { brand } = await loadStoreBrand(admin, order.store_id);
  const items = await toEmailItems(admin, (order.products as OrderProductSnapshot[]) || []);
  const statusUrl =
    brand.storefrontUrl && order.status_token
      ? `${brand.storefrontUrl.replace(/\/$/, "")}/orders/${order.status_token}`
      : null;

  return { order, to, brand, items, statusUrl, orderNumber: shortOrderNumber(orderId) };
}

export async function sendOrderTrackingUpdatedEmail(opts: {
  admin: SupabaseClient;
  stripe: Stripe | null;
  orderId: string;
}): Promise<void> {
  try {
    const ctx = await loadOrderForEmail(opts.admin, opts.orderId);
    if (!ctx) return;
    await deliver(
      "tracking updated",
      renderTrackingUpdated({
        brand: ctx.brand,
        orderNumber: ctx.orderNumber,
        carrier: ctx.order.shipping_carrier,
        trackingNumber: ctx.order.tracking_number,
        trackingUrl: ctx.order.tracking_url,
        statusUrl: ctx.statusUrl,
      }),
      {
        to: ctx.to,
        fromName: ctx.brand.name,
        idempotencyKey: `order-tracking/${opts.orderId}/${encodeURIComponent(ctx.order.tracking_number || "none").slice(0, 60)}`,
      }
    );
  } catch (err) {
    console.error(`[email] Tracking update email error for ${opts.orderId}:`, err instanceof Error ? err.message : err);
  }
}

export async function sendOrderDeliveredEmail(opts: {
  admin: SupabaseClient;
  stripe: Stripe | null;
  orderId: string;
}): Promise<void> {
  try {
    const ctx = await loadOrderForEmail(opts.admin, opts.orderId);
    if (!ctx) return;
    await deliver(
      "delivered",
      renderDelivered({
        brand: ctx.brand,
        orderNumber: ctx.orderNumber,
        orderedAt: ctx.order.created_at,
        deliveredAt: ctx.order.delivered_at || new Date().toISOString(),
        currency: String(ctx.order.currency || "GBP"),
        items: ctx.items,
        statusUrl: ctx.statusUrl,
      }),
      {
        to: ctx.to,
        fromName: ctx.brand.name,
        idempotencyKey: `order-delivered/${opts.orderId}`,
      }
    );
  } catch (err) {
    console.error(`[email] Delivered email error for ${opts.orderId}:`, err instanceof Error ? err.message : err);
  }
}

export async function sendOrderCancelledEmail(opts: {
  admin: SupabaseClient;
  stripe: Stripe | null;
  orderId: string;
  refundedAmount?: number;
  reason?: string | null;
}): Promise<void> {
  try {
    const ctx = await loadOrderForEmail(opts.admin, opts.orderId);
    if (!ctx) return;
    await deliver(
      "cancelled",
      renderCancelled({
        brand: ctx.brand,
        orderNumber: ctx.orderNumber,
        currency: String(ctx.order.currency || "GBP"),
        refundedAmount: opts.refundedAmount ?? ctx.order.refunded_amount,
        reason: opts.reason ?? ctx.order.cancel_reason,
        items: ctx.items,
        statusUrl: ctx.statusUrl,
      }),
      {
        to: ctx.to,
        fromName: ctx.brand.name,
        idempotencyKey: `order-cancelled/${opts.orderId}`,
      }
    );
  } catch (err) {
    console.error(`[email] Cancelled email error for ${opts.orderId}:`, err instanceof Error ? err.message : err);
  }
}

export async function sendOrderRefundedEmail(opts: {
  admin: SupabaseClient;
  stripe: Stripe | null;
  orderId: string;
  refundAmount: number;
  refundId?: string | null;
}): Promise<void> {
  try {
    const ctx = await loadOrderForEmail(opts.admin, opts.orderId);
    if (!ctx) return;
    const isFullRefund = Number(ctx.order.refunded_amount ?? opts.refundAmount) >= Number(ctx.order.total || 0);
    await deliver(
      "refunded",
      renderRefunded({
        brand: ctx.brand,
        orderNumber: ctx.orderNumber,
        currency: String(ctx.order.currency || "GBP"),
        refundAmount: opts.refundAmount,
        isFullRefund,
        statusUrl: ctx.statusUrl,
      }),
      {
        to: ctx.to,
        fromName: ctx.brand.name,
        idempotencyKey: `order-refunded/${opts.orderId}/${opts.refundId || "latest"}`,
      }
    );
  } catch (err) {
    console.error(`[email] Refunded email error for ${opts.orderId}:`, err instanceof Error ? err.message : err);
  }
}

/**
 * Sends a one-time "How was your order?" review-request email after fulfilment
 * when the store has reviews access and the owner has not turned the email off.
 * Atomically marks `orders.review_request_sent_at` so it is sent at most once per order.
 */
export async function sendOrderReviewRequestEmail(opts: {
  admin: SupabaseClient;
  orderId: string;
}): Promise<void> {
  try {
    const ctx = await loadOrderForEmail(opts.admin, opts.orderId);
    if (!ctx) return;

    const storeId = String(ctx.order.store_id || "");
    if (!storeId || !ctx.brand.storefrontUrl) return;

    const { data: storeRow } = await opts.admin
      .from("stores")
      .select("id, current_plan_name, reviews_addon_active, reviews_request_email_enabled")
      .eq("id", storeId)
      .maybeSingle();

    if (!storeRow || !storeHasReviews(storeRow)) return;
    if (storeRow.reviews_request_email_enabled === false) return;

    // Respect the storefront reviews switch: do not email shoppers when reviews are turned off
    const { data: themeRow } = await opts.admin
      .from("store_theme_configs")
      .select("theme_settings")
      .eq("store_id", storeId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const themeSettings =
      themeRow?.theme_settings && typeof themeRow.theme_settings === "object"
        ? (themeRow.theme_settings as Record<string, unknown>)
        : {};
    if (themeSettings.reviewsEnabled !== true) return;

    // Atomically claim the one-time review request per order
    const { data: claimed } = await opts.admin
      .from("orders")
      .update({ review_request_sent_at: new Date().toISOString() })
      .eq("id", opts.orderId)
      .is("review_request_sent_at", null)
      .select("id")
      .maybeSingle();

    if (!claimed) return;

    const productsList = Array.isArray(ctx.order.products)
      ? (ctx.order.products as Array<{ product_id?: string; productId?: string; id?: string; name?: string }>)
      : [];
    const firstProd = productsList[0];
    const firstProdId = firstProd?.product_id || firstProd?.productId || firstProd?.id || null;
    let productHandle: string | null = null;
    let productName = firstProd?.name || "your purchase";
    if (firstProdId) {
      const { data: prodRow } = await opts.admin
        .from("products")
        .select("id, handle, name")
        .eq("id", firstProdId)
        .eq("store_id", storeId)
        .maybeSingle();
      if (prodRow) {
        productHandle = prodRow.handle || prodRow.id;
        productName = prodRow.name || productName;
      }
    }

    const baseUrl = ctx.brand.storefrontUrl.replace(/\/$/, "");
    const reviewUrl = productHandle
      ? `${baseUrl}/product/${encodeURIComponent(productHandle)}#write-review`
      : baseUrl;

    await deliver(
      "review-request",
      renderReviewRequest({
        brand: ctx.brand,
        orderNumber: ctx.orderNumber,
        productName,
        reviewUrl,
      }),
      {
        to: ctx.to,
        fromName: ctx.brand.name,
        idempotencyKey: `order-review-request/${opts.orderId}`,
      }
    );
  } catch (err) {
    console.error(
      `[email] Review request email error for ${opts.orderId}:`,
      err instanceof Error ? err.message : err
    );
  }
}
