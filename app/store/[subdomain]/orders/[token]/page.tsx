import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { loadOrderStatusByToken } from "@/lib/storefront/loadOrderStatus";
import { storePathPrefix } from "@/lib/blog/storefrontBlog";
import { BuyerIssues } from "@/components/issues/BuyerIssues";
import { SaveOrderToAccount } from "@/components/stalls/chat/SaveOrderToAccount";
import { formatCurrency, formatDate } from "@/lib/utils";

export default async function CustomerOrderStatusPage({
  params,
}: {
  params: Promise<{ subdomain: string; token: string }>;
}) {
  const { subdomain, token } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;

  const admin = createAdminClient();
  const order = await loadOrderStatusByToken(admin, access.store.id, token);
  if (!order) notFound();

  const isCancelled = order.fulfillmentStatus === "cancelled";
  const stepIndex =
    order.fulfillmentStatus === "delivered"
      ? 3
      : order.fulfillmentStatus === "shipped"
      ? 2
      : 1;

  const homeHref = (await storePathPrefix(subdomain)) || "/";

  return (
    <main className="min-h-screen bg-[#FAF8F5] px-4 py-12 text-[#18181B]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
              {access.store.name}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              Order {order.orderNumber}
            </h1>
            <p className="text-sm text-neutral-500">
              Placed on {formatDate(order.createdAt)}
            </p>
          </div>
          <Link
            href={homeHref}
            className="text-sm font-medium underline underline-offset-4"
          >
            Back to store
          </Link>
        </div>

        <section className="rounded-xl border border-neutral-200 bg-white p-6 space-y-5">
          {isCancelled ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              This order was cancelled
              {order.refundedAmount > 0
                ? ` and ${formatCurrency(order.refundedAmount, order.currency)} was refunded.`
                : "."}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { label: "Ordered", active: stepIndex >= 1 },
                { label: "Shipped", active: stepIndex >= 2 },
                { label: "Delivered", active: stepIndex >= 3 },
              ].map((step) => (
                <div key={step.label} className="space-y-2">
                  <div
                    className={`h-1.5 rounded-full ${
                      step.active ? "bg-neutral-900" : "bg-neutral-200"
                    }`}
                  />
                  <p
                    className={`text-xs font-semibold ${
                      step.active ? "text-neutral-900" : "text-neutral-400"
                    }`}
                  >
                    {step.label}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(order.shippingCarrier || order.trackingNumber || order.trackingUrl) && (
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm space-y-1">
              <p className="font-semibold text-neutral-900">Tracking details</p>
              {order.shippingCarrier && (
                <p className="text-neutral-600">Carrier: {order.shippingCarrier}</p>
              )}
              {order.trackingNumber && (
                <p className="text-neutral-600">Tracking number: {order.trackingNumber}</p>
              )}
              {order.trackingUrl && (
                <a
                  href={order.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block pt-1 font-medium text-neutral-900 underline"
                >
                  Track your parcel →
                </a>
              )}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold">Items</h2>
          <div className="divide-y divide-neutral-100">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-neutral-900">{item.name}</p>
                  <p className="text-xs text-neutral-500">Qty: {item.quantity}</p>
                </div>
                <p className="font-semibold tabular-nums">
                  {formatCurrency(item.price, order.currency)}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-neutral-200 pt-4 text-sm">
            {order.subtotal != null && (
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>{formatCurrency(order.subtotal, order.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600">
              <span>Shipping</span>
              <span>{formatCurrency(order.shippingCost, order.currency)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span>-{formatCurrency(order.discountAmount, order.currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-neutral-200 pt-2 font-semibold text-neutral-900">
              <span>Total</span>
              <span>{formatCurrency(order.total, order.currency)}</span>
            </div>
            {order.refundedAmount > 0 && (
              <div className="flex justify-between text-xs text-neutral-500">
                <span>Refunded</span>
                <span>-{formatCurrency(order.refundedAmount, order.currency)}</span>
              </div>
            )}
          </div>
        </section>

        {order.downloads.length > 0 ? (
          <section className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold">Your downloads</h2>
            {order.downloads.map((file) => (
              <div key={file.productId} className="flex items-center justify-between gap-4 text-sm">
                <p className="min-w-0 font-medium text-neutral-900">{file.name}</p>
                <a
                  href={`/api/stalls/orders/${order.id}/download?productId=${file.productId}&token=${encodeURIComponent(token)}`}
                  className="shrink-0 rounded-md bg-neutral-900 px-4 py-2 font-semibold text-white hover:bg-neutral-700"
                >
                  Download
                </a>
              </div>
            ))}
            <p className="text-xs text-neutral-500">Each link is private and expires after a minute. Press Download again for a new one.</p>
          </section>
        ) : null}

        {order.paymentStatus !== "pending" && order.paymentStatus !== "failed" ? (
          <SaveOrderToAccount orderId={order.id} token={token} subdomain={subdomain} kind="store" />
        ) : null}

        {order.paymentStatus !== "failed" ? <BuyerIssues orderId={order.id} token={token} kind="store" /> : null}

        {order.maskedAddress.length > 0 && (
          <section className="rounded-xl border border-neutral-200 bg-white p-6 space-y-1.5">
            <h2 className="text-base font-semibold">Shipping destination</h2>
            {order.maskedAddress.map((line, i) => (
              <p key={i} className="text-sm text-neutral-600">
                {line}
              </p>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
