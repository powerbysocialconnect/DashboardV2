"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import "./owner-bookings.css";
import { formatBookingsAddonPrice, isBookingsAddonUnpaid, type BookingsAddonState } from "@/lib/bookings/addon";
import { OwnerPageHead } from "./OwnerBookingParts";
import { OwnerConfirmDialog } from "./OwnerControls";
import { useBookingsAddon } from "./useBookingsAddon";

export interface BookingsAddonProps {
  storeId: string;
  state: BookingsAddonState;
  /** The payment was made, but Stripe could not confirm it yet. */
  pending?: boolean;
}

const INCLUDES = [
  ["Your own booking page", "Clients pick a service, a person and a free time, and a Book link appears on your website."],
  ["Calendar and team", "Each team member has their own hours, days off and services. You can add bookings by hand too."],
  ["Deposits by card", "Take a fixed amount, a percentage or the full price when clients book, through your own Stripe account."],
  ["Changes without phone calls", "Clients move or cancel from a link in their email, within the notice you set."],
  ["Client list", "Past and upcoming visits, contact details and your private notes in one place."],
  ["Email confirmations", "Clients get an email when they book, and when a booking is moved or cancelled."],
] as const;

/** The buttons to buy the add-on or to sort out a failed payment, with every reason why one is missing. */
export function BookingsAddonActions({ storeId, state, pending = false }: BookingsAddonProps) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const addon = useBookingsAddon(storeId, () => router.refresh());

  if (!state.canManage) {
    return <p className="ob-section-lead">Only the website owner can buy this add-on or change its payment.</p>;
  }

  if (pending) {
    return (
      <>
        <p className="ob-section-lead">We are waiting for Stripe to confirm your payment. This normally takes less than a minute.</p>
        <button type="button" className="ob-btn-secondary ob-addon-button" onClick={() => router.refresh()}>
          Check again
        </button>
      </>
    );
  }

  if (isBookingsAddonUnpaid(state.status)) {
    return (
      <>
        <div className="ob-addon-buttons">
          {state.payUrl && (
            <a className="ob-btn" href={state.payUrl}>
              Pay the open invoice
            </a>
          )}
          <button type="button" className="ob-btn-secondary" disabled={addon.busy !== null} onClick={() => setAsking(true)}>
            Cancel the add-on
          </button>
        </div>
        {!state.payUrl && (
          <p className="ob-section-lead">
            We could not load the invoice just now. Stripe tries your card again on its own, or you can cancel and buy the add-on again.
          </p>
        )}
        {addon.error && <p className="ob-field-error" role="alert">{addon.error}</p>}
        <OwnerConfirmDialog
          open={asking}
          title="Cancel Bookings?"
          description="The open invoice is no longer collected. Your bookings and clients stay saved, and you can buy the add-on again at any time."
          confirmLabel="Cancel the add-on"
          danger
          busy={addon.busy === "cancel"}
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            await addon.cancel();
            setAsking(false);
          }}
        />
      </>
    );
  }

  if (state.blockedReason) {
    return (
      <>
        <p className="ob-section-lead">{state.blockedReason}</p>
        <a className="ob-btn-secondary ob-addon-button" href="/dashboard/billing">
          Go to Billing
        </a>
      </>
    );
  }

  const { monthly, yearly } = state.options;
  const monthlyPrice = formatBookingsAddonPrice("monthly");
  const yearlyPrice = formatBookingsAddonPrice("yearly");
  if (!monthly && !yearly) {
    return (
      <p className="ob-section-lead">
        Bookings ({monthlyPrice} or {yearlyPrice}) is not on sale yet, so it cannot be bought today. This page will show the options when it is.
      </p>
    );
  }
  return (
    <>
      <div className="ob-addon-buttons">
        {monthly && (
          <button type="button" className="ob-btn" disabled={addon.busy !== null} onClick={() => addon.buy("monthly")}>
            {addon.busy === "monthly" ? "Opening payment…" : `Pay monthly (${monthlyPrice})`}
          </button>
        )}
        {yearly && (
          <button
            type="button"
            className={monthly ? "ob-btn-secondary" : "ob-btn"}
            disabled={addon.busy !== null}
            onClick={() => addon.buy("yearly")}
          >
            {addon.busy === "yearly" ? "Opening payment…" : `Pay yearly (${yearlyPrice})`}
          </button>
        )}
      </div>
      {addon.error && <p className="ob-field-error" role="alert">{addon.error}</p>}
      <p className="ob-section-lead">
        {monthlyPrice} or {yearlyPrice}, billed on top of your website plan.
        {!monthly && " Paying monthly is not available yet."}
        {!yearly && " Paying yearly is not available yet."}
      </p>
    </>
  );
}

/** The Bookings page of a website that never had bookings. */
export function BookingsAddonOffer({ siteName, ...props }: BookingsAddonProps & { siteName: string }) {
  const unpaid = isBookingsAddonUnpaid(props.state.status);
  return (
    <div className="ob-root">
      <OwnerPageHead title="Bookings" intro="Let clients book appointments on your website" site={siteName} />
      <div className="ob-editor ob-addon">
        <section className="ob-card">
          <h2>What you get</h2>
          <dl className="ob-addon-list">
            {INCLUDES.map(([name, text]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="ob-card ob-stack ob-addon-buy">
          <div>
            <h2>{props.pending ? "Confirming your payment" : unpaid ? "Your last payment did not go through" : "Add Bookings to your website"}</h2>
            <p className="ob-section-lead">
              {unpaid
                ? "Bookings switches back on as soon as the invoice is paid."
                : "A paid add-on, charged on top of your website plan. Cancel in Billing at any time and it stays on until the end of the time you paid for."}
            </p>
          </div>
          <BookingsAddonActions {...props} />
        </section>
      </div>
    </div>
  );
}

/** Above the calendar of a website whose add-on ended. */
export function BookingsAddonEnded(props: BookingsAddonProps) {
  const unpaid = isBookingsAddonUnpaid(props.state.status);
  return (
    <section className="ob-card ob-stack ob-addon-ended">
      <div>
        <h2>{props.pending ? "Confirming your payment" : unpaid ? "Your last payment did not go through" : "Bookings is off for this website"}</h2>
        <p className="ob-section-lead">
          New bookings are off and the Book link is hidden. You can still manage the bookings you have, and clients can still view or
          cancel theirs. Your services, team and settings are saved and come back when {unpaid ? "the invoice is paid" : "you turn Bookings on again"}.
        </p>
      </div>
      <BookingsAddonActions {...props} />
    </section>
  );
}
