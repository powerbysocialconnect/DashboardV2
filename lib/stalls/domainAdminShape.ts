import type { AdminDomainOrderRow, DomainAdminAction, DomainOrderRow, DomainOrderStatus } from "./domainPurchase";

/** The statuses and action names the admin Domains screen uses, mapped from the stored ones. */
export type AdminScreenStatus =
  | "awaiting_payment"
  | "domain_upgrade_needed"
  | "purchased_dns_pending"
  | "connecting"
  | "active"
  | "cannot_register"
  | "refunded"
  | "cancelled";

const STATUS_MAP: Record<DomainOrderStatus, AdminScreenStatus> = {
  awaiting_payment: "awaiting_payment",
  domain_upgrade_needed: "domain_upgrade_needed",
  registering: "domain_upgrade_needed",
  purchased: "purchased_dns_pending",
  connected: "connecting",
  active: "active",
  failed_refunded: "refunded",
  refund_failed: "cannot_register",
  cancelled: "cancelled",
};

export const adminScreenStatus = (s: DomainOrderStatus): AdminScreenStatus => STATUS_MAP[s];

const ACTION_MAP: Record<string, DomainAdminAction> = {
  mark_purchased_dns_pending: "mark_purchased",
  mark_purchased: "mark_purchased",
  connect_vercel: "connect",
  connect: "connect",
  mark_active: "check",
  check: "check",
  cannot_register_refund: "cannot_register",
  cannot_register: "cannot_register",
  mark_renewed: "mark_renewed",
};

export function parseAdminAction(v: unknown): DomainAdminAction | null {
  return typeof v === "string" && Object.hasOwn(ACTION_MAP, v) ? ACTION_MAP[v] : null;
}

export function adminOrderJson(o: AdminDomainOrderRow) {
  const c = o.contact;
  return {
    id: o.orderId,
    store_id: o.stall.id,
    lane: o.lane,
    stall_name: o.stall.name,
    stall_subdomain: o.stall.subdomain,
    owner_name: c ? `${c.firstName} ${c.lastName}`.trim() : null,
    owner_email: o.ownerEmail,
    domain: o.domain,
    years: o.years,
    amount_paid_minor: o.amountMinor,
    currency: o.currency,
    status: adminScreenStatus(o.status),
    availability: o.availability,
    contact: c,
    admin_note: o.adminNote,
    error: o.error,
    refunded: o.status === "failed_refunded",
    age_hours: o.ageHours,
    days_to_expiry: o.daysToExpiry,
    renewal_due: o.renewalDue,
    expires_at: o.expiresAt,
    auto_renew: o.autoRenew,
    created_at: o.createdAt,
    updated_at: o.updatedAt,
  };
}

export function adminRowJson(o: DomainOrderRow, base: AdminDomainOrderRow | undefined) {
  return base ? adminOrderJson(base) : { id: o.id, status: adminScreenStatus(o.status) };
}
