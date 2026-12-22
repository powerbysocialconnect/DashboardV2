"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { RegistrantContact } from "@/lib/vercel/registrar";

export interface DomainSearchResultItem {
  domain: string;
  tld: string;
  available: boolean;
  priceMinor: number;
  currency: "GBP";
  renewalMinor: number;
  availabilityConfirmed?: boolean;
  unavailableReason?: "taken" | "lookup_failed" | "unconfirmed";
}

export interface DomainSearchResponse {
  query: string;
  purchaseAvailable: boolean;
  results: DomainSearchResultItem[];
  unsupported?: Array<{ tld: string; message: string }>;
}

export type DomainOrderDetail =
  | "awaiting_payment"
  | "domain_upgrade_needed"
  | "paid"
  | "registering"
  | "purchased_dns_pending"
  | "connecting"
  | "waiting_dns"
  | "active"
  | "cannot_register"
  | "refunded"
  | "cancelled";

export interface DomainOrderStatus {
  orderId: string;
  domain: string;
  state: "pending" | "active" | "failed";
  detail: DomainOrderDetail;
  message?: string;
  refunded: boolean;
  domainId?: string;
  expiresAt?: string;
  priceMinor: number;
  currency: string;
  years?: number;
}

export type DomainLane = "stall" | "store" | "website";

function describeOrder(ord: DomainOrderStatus, lane: DomainLane = "stall"): {
  label: string;
  tone: "ok" | "wait" | "bad";
  description: string;
} {
  const siteWord = lane === "website" ? "website" : lane === "store" ? "store" : "stall";
  if (ord.state === "active" || ord.detail === "active") {
    return {
      label: "Live",
      tone: "ok",
      description:
        ord.message ||
        `Your domain is registered and live on your ${siteWord}. We have emailed you a confirmation.`,
    };
  }
  if (ord.refunded || ord.detail === "refunded" || ord.detail === "cannot_register") {
    return {
      label: "Refunded",
      tone: "bad",
      description:
        ord.message ||
        "We could not register this domain and refunded your payment in full via Stripe.",
    };
  }
  if (ord.detail === "cancelled") {
    return {
      label: "Cancelled",
      tone: "bad",
      description: ord.message || "Checkout was cancelled. You were not charged.",
    };
  }
  if (ord.state === "failed") {
    return {
      label: "Needs attention",
      tone: "bad",
      description: ord.message || "We could not complete this domain order.",
    };
  }
  if (ord.detail === "awaiting_payment") {
    return {
      label: "Awaiting payment",
      tone: "wait",
      description: ord.message || "Complete payment in Stripe to submit your domain request.",
    };
  }
  if (ord.detail === "purchased_dns_pending" || ord.detail === "waiting_dns") {
    return {
      label: "Setting up DNS",
      tone: "wait",
      description:
        ord.message ||
        `Your domain is registered. We are configuring DNS so it points to your ${siteWord}.`,
    };
  }
  if (ord.detail === "connecting") {
    return {
      label: "Connecting",
      tone: "wait",
      description:
        ord.message || `Connecting your domain to your ${siteWord} and securing HTTPS.`,
    };
  }
  return {
    label:
      ord.detail === "registering"
        ? "Registering"
        : lane === "stall"
          ? "Domain upgrade needed"
          : "Order received",
    tone: "wait",
    description:
      ord.message ||
      "Paid. Our team is registering this domain in your name and will email you when it is live.",
  };
}

const EMPTY_CONTACT: RegistrantContact = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address1: "",
  city: "",
  state: "",
  zip: "",
  country: "GB",
  companyName: "",
};

function formatMoney(minor: number, currency = "GBP"): string {
  const value = minor / 100;
  const symbol = currency === "GBP" ? "£" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return Number.isInteger(value) ? `${symbol}${value}` : `${symbol}${value.toFixed(2)}`;
}

export function StallDomainBuyCard({
  baseUrl,
  lane = "stall",
  purchaseAvailable,
  orders: initialOrders = [],
  activeOrderId,
  cancelledReturn,
  onFocusConnect,
  onChanged,
}: {
  /** "stall", "store" or "website": the words used for the owner's own thing. */
  lane?: "stall" | "store" | "website";
  baseUrl: string;
  purchaseAvailable: boolean;
  orders?: DomainOrderStatus[];
  activeOrderId?: string | null;
  cancelledReturn?: boolean;
  onFocusConnect?: (prefillDomain?: string) => void;
  onChanged: () => void | Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchData, setSearchData] = useState<DomainSearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selected, setSelected] = useState<DomainSearchResultItem | null>(null);
  const [contact, setContact] = useState<RegistrantContact>(EMPTY_CONTACT);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(
    cancelledReturn ? "Checkout was cancelled. You have not been charged." : null
  );

  const [orders, setOrders] = useState<DomainOrderStatus[]>(initialOrders);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  // Poll any pending order (or the order returned from Stripe Checkout) every 3 seconds.
  const trackedPendingId =
    activeOrderId && !orders.some((o) => o.orderId === activeOrderId && o.state !== "pending")
      ? activeOrderId
      : orders.find((o) => o.state === "pending")?.orderId ?? null;

  useEffect(() => {
    if (!trackedPendingId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(`${baseUrl}/orders/${encodeURIComponent(trackedPendingId)}`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const next = (await res.json()) as DomainOrderStatus;
        setOrders((prev) => {
          const rest = prev.filter((o) => o.orderId !== next.orderId);
          return [next, ...rest];
        });
        if (next.state !== "pending") {
          void onChanged();
        }
      } catch {
        // Keep polling quietly on transient network hiccups.
      }
    };

    void poll();
    const timer = setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [baseUrl, trackedPendingId, onChanged]);

  async function runSearch(event?: React.FormEvent) {
    event?.preventDefault();
    const q = query.trim();
    if (!q) return;

    setSearching(true);
    setSearchError(null);
    setBuyError(null);
    setFieldErrors({});
    setSelected(null);

    try {
      const res = await fetch(`${baseUrl}/search?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSearchData(null);
        setSearchError(
          data.error || "We could not check domain availability right now. Please try again."
        );
      } else {
        setSearchData(data as DomainSearchResponse);
      }
    } catch {
      setSearchError("We could not reach the server. Please try again.");
    }
    setSearching(false);
  }

  async function submitPurchase(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;

    if (!acceptTerms) {
      setBuyError(
        "Please confirm that you understand domain purchases are non-refundable once registered and renew yearly."
      );
      return;
    }

    const cleanPhone = contact.phone.replace(/\s+/g, "");
    if (!/^\+\d{10,15}$/.test(cleanPhone)) {
      setFieldErrors({
        phone: "Use international format starting with + (for example +447700900123).",
      });
      return;
    }

    setSubmitting(true);
    setBuyError(null);
    setFieldErrors({});

    try {
      const res = await fetch(`${baseUrl}/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: selected.domain,
          expectedPriceMinor: selected.priceMinor,
          contact: {
            ...contact,
            phone: cleanPhone,
            country: contact.country.trim().toUpperCase(),
          },
          acceptTerms: true,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data.code === "PRICE_CHANGED" && typeof data.priceMinor === "number") {
        setSelected((prev) => (prev ? { ...prev, priceMinor: data.priceMinor } : prev));
        setBuyError(
          `The price just updated to ${formatMoney(data.priceMinor, selected.currency)}. Review the new price and try again.`
        );
        setSubmitting(false);
        return;
      }

      if (res.status === 422 && data.code === "CONTACT_INVALID" && data.fields) {
        setFieldErrors(data.fields as Record<string, string>);
        setBuyError(data.error || "Please fix the highlighted contact fields.");
        setSubmitting(false);
        return;
      }

      if (!res.ok) {
        setBuyError(
          data.error ||
            "We could not start your domain purchase. You have not been charged."
        );
        setSubmitting(false);
        return;
      }

      if (typeof data.checkoutUrl === "string" && data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      if (data.orderId) {
        setOrders((prev) => [
          {
            orderId: data.orderId,
            domain: data.domain ?? selected.domain,
            state: "pending",
            detail: "awaiting_payment",
            refunded: false,
            priceMinor: data.priceMinor ?? selected.priceMinor,
            currency: data.currency ?? selected.currency,
          },
          ...prev,
        ]);
      }
      setSelected(null);
      await onChanged();
    } catch {
      setBuyError("We could not reach the server. You have not been charged.");
    }
    setSubmitting(false);
  }

  function updateField<K extends keyof RegistrantContact>(
    key: K,
    value: RegistrantContact[K]
  ) {
    setContact((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  // The stall dashboard has its own quieter look; the website and store Domains page keeps the fuller one.
  const isStall = lane === "stall";
  const canBuy = searchData ? searchData.purchaseAvailable : purchaseAvailable;

  return (
    <section className="pc-sd-card" aria-labelledby="buy-domain-heading">
      {isStall ? (
        <h2 id="buy-domain-heading">Buy a domain</h2>
      ) : (
        <>
      <div className="pc-sd-feature-head">
        <h2 id="buy-domain-heading">Buy a new domain</h2>
        <span className="pc-sd-badge is-neutral">From £15/yr</span>
      </div>
      <p className="pc-sd-hint">
        Search available <b>.com</b>, <b>.co.uk</b>, <b>.uk</b>, <b>.shop</b>,
        and <b>.store</b> domains. Pay once via Stripe and our team registers
        the domain in your name, sets up DNS, and emails you when it is live.
        Availability is confirmed by hand before registration (full refund if
        unavailable).
      </p>
        </>
      )}

      {orders.length > 0 ? (
        <div className="pc-sd-group" aria-live="polite">
          {orders.map((ord) => {
            const view = describeOrder(ord, lane);
            return (
              <div
                key={ord.orderId}
                className="pc-sd-card"
                style={{ boxShadow: "none", marginBottom: 8 }}
              >
                <div className="pc-sd-feature-head" style={{ flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    {view.tone === "ok" ? (
                      <CheckCircle2 size={16} aria-hidden="true" />
                    ) : view.tone === "bad" ? (
                      <AlertCircle size={16} aria-hidden="true" />
                    ) : ord.detail === "connecting" || ord.detail === "awaiting_payment" ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Clock size={16} aria-hidden="true" />
                    )}
                    <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                      {ord.domain}
                    </span>
                  </div>
                  <span
                    className={`pc-sd-badge ${view.tone === "ok" ? "is-ok" : "is-neutral"}`}
                  >
                    {view.label}
                  </span>
                </div>
                <p className="pc-sd-hint" style={{ marginTop: 4 }}>
                  {view.description}
                </p>
              </div>
            );
          })}
        </div>
      ) : null}

      <form onSubmit={(e) => void runSearch(e)} className="pc-sd-group">
        <label className="pc-sd-field">
          <span>Search for a domain</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isStall ? "Enter a domain name" : "mybrand"}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={253}
            disabled={searching || submitting}
          />
        </label>
        <button
          type="submit"
          className="pc-sd-btn is-primary pc-sd-group"
          disabled={searching || submitting || !query.trim()}
          style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
        >
          {searching ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : isStall ? null : (
            <Search size={16} aria-hidden="true" />
          )}
          {searching ? "Searching..." : "Search domains"}
        </button>
      </form>

      {searchError ? (
        <p className="pc-sd-message is-error pc-sd-group" role="alert">
          {searchError}
        </p>
      ) : null}

      {buyError && !selected ? (
        <p className="pc-sd-hint pc-sd-group" role="alert">
          {buyError}
        </p>
      ) : null}

      {searchData && !selected ? (
        <div className="pc-sd-group pc-owner-domain-results" style={{ display: "grid", gap: 8 }}>
          {searchData.results.map((item) => (
            <div
              key={item.domain}
              className="pc-sd-card"
              style={{ boxShadow: "none", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}
            >
              <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                <p style={{ fontWeight: 600, margin: 0, overflowWrap: "anywhere" }}>
                  {item.domain}
                </p>
                <p className="pc-sd-hint" style={{ marginTop: 2 }}>
                  {item.available ? (
                    <>
                      {formatMoney(item.priceMinor, item.currency)} first year · Renews at{" "}
                      {formatMoney(item.renewalMinor, item.currency)}/yr until cancelled ·{" "}
                      {item.availabilityConfirmed === false || item.unavailableReason === "unconfirmed"
                        ? "We will confirm availability before registering"
                        : "Looks available. We confirm when registering"}
                    </>
                  ) : item.unavailableReason === "lookup_failed" ? (
                    "We could not check automatically. Our team will confirm availability before registering."
                  ) : (
                    "Already taken"
                  )}
                </p>
              </div>
              {(item.available || item.unavailableReason === "lookup_failed") && canBuy ? (
                <button
                  type="button"
                  className="pc-sd-btn is-primary"
                  onClick={() => {
                    setSelected(item);
                    setBuyError(null);
                    setFieldErrors({});
                    setAcceptTerms(false);
                  }}
                >
                  {isStall ? "Buy" : <>Choose · {formatMoney(item.priceMinor, item.currency)}</>}
                </button>
              ) : (
                <span className="pc-sd-badge is-neutral">
                  {item.available ? "Unavailable" : "Taken"}
                </span>
              )}
            </div>
          ))}

          {isStall && canBuy ? (
            <p className="pc-sd-hint">
              You pay through Stripe, then our team registers the domain in your name and emails you when it is live. If
              we cannot register it, we refund you in full.
            </p>
          ) : null}

          {searchData.unsupported && searchData.unsupported.length > 0 ? (
            <div
              className="pc-sd-card"
              style={{ boxShadow: "none", borderStyle: "dashed" }}
            >
              <p className="pc-sd-hint" style={{ margin: 0 }}>
                {searchData.unsupported[0].message}
              </p>
              {lane !== "stall" && onFocusConnect ? (
                <button
                  type="button"
                  className="pc-sd-btn pc-sd-group"
                  onClick={() => onFocusConnect(searchData.query)}
                >
                  Connect a domain you own
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {selected ? (
        <form onSubmit={submitPurchase} className="pc-sd-card pc-sd-group" style={{ boxShadow: "none" }}>
          <div className="pc-sd-feature-head">
            <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>
              {selected.domain}
            </span>
            <span className="pc-sd-badge is-ok">
              {formatMoney(selected.priceMinor, selected.currency)} / yr
            </span>
          </div>
          <p className="pc-sd-hint" style={{ marginTop: 4 }}>
            Renews yearly at {formatMoney(selected.renewalMinor, selected.currency)}/yr until
            cancelled. Domain purchases are not refundable once registered.
          </p>

          <p
            className="pc-sd-hint pc-sd-group"
            style={{ display: "flex", gap: 6, alignItems: "center" }}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Your contact details (so the domain is registered in your name).</span>
          </p>

          <div
            style={{
              display: "grid",
              gap: 10,
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              marginTop: 10,
            }}
          >
            {(
              [
                ["firstName", "First name", "text", "given-name", true, ""],
                ["lastName", "Last name", "text", "family-name", true, ""],
                ["email", "Email", "email", "email", true, ""],
                ["phone", "Phone (with + code)", "tel", "tel", true, "+447700900123"],
                ["address1", "Address line 1", "text", "street-address", true, ""],
                ["city", "City", "text", "address-level2", true, ""],
                ["state", "County / State", "text", "address-level1", true, ""],
                ["zip", "Postcode / ZIP", "text", "postal-code", true, ""],
                ["country", "Country (2 letters)", "text", "country", true, "GB"],
                ["companyName", "Company (optional)", "text", "organization", false, ""],
              ] as const
            ).map(([key, label, type, autoComplete, req, placeholder]) => (
              <label key={key} className="pc-sd-field">
                <span>{label}</span>
                <input
                  required={req}
                  type={type}
                  placeholder={placeholder || undefined}
                  maxLength={key === "country" ? 2 : undefined}
                  autoComplete={autoComplete}
                  value={contact[key] ?? ""}
                  onChange={(e) =>
                    updateField(
                      key,
                      key === "country" ? e.target.value.toUpperCase() : e.target.value
                    )
                  }
                  aria-invalid={Boolean(fieldErrors[key])}
                />
                {fieldErrors[key] ? (
                  <small style={{ color: "var(--destructive, #b91c1c)", fontSize: 12 }}>
                    {fieldErrors[key]}
                  </small>
                ) : null}
              </label>
            ))}
          </div>

          <label
            className="pc-sd-group"
            style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}
          >
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              I understand domain purchases are not refundable once registered, and{" "}
              <b>{selected.domain}</b> renews yearly at{" "}
              {formatMoney(selected.renewalMinor, selected.currency)}/yr until cancelled.
            </span>
          </label>

          {buyError ? (
            <p className="pc-sd-message is-error pc-sd-group" role="alert">
              {buyError}
            </p>
          ) : null}

          <div
            className="pc-sd-plan-actions"
            style={{ marginTop: 12, flexWrap: "wrap", gap: 8 }}
          >
            <button
              type="submit"
              className="pc-sd-btn is-primary"
              disabled={submitting || !acceptTerms}
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
              {submitting
                ? "Starting checkout..."
                : `Continue to payment (${formatMoney(selected.priceMinor, selected.currency)})`}
            </button>
            <button
              type="button"
              className="pc-sd-btn"
              disabled={submitting}
              onClick={() => {
                setSelected(null);
                setBuyError(null);
                setFieldErrors({});
              }}
            >
              Back to results
            </button>
          </div>
          <p className="pc-sd-hint" style={{ marginTop: 8 }}>
            You pay via Stripe first. Our team registers the domain in your name
            after payment and emails you when it is live. If we cannot register
            it, we refund your payment in full.
          </p>
        </form>
      ) : null}
    </section>
  );
}
