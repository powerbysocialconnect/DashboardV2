"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useBookingsAddon } from "@/components/bookings/useBookingsAddon";
import { formatBookingsAddonPrice, isBookingsAddonUnpaid, type BookingsAddonState } from "@/lib/bookings/addon";
import { formatDate } from "@/lib/utils";

function describe(state: BookingsAddonState): string {
  const date = state.periodEnd ? formatDate(state.periodEnd) : null;
  const paid = state.status === "active" || state.status === "trialing";
  if (paid && state.cancelAtPeriodEnd) {
    return `Cancelled. ${date ? `Bookings stays on until ${date}, and you are not charged again.` : "You are not charged again."}`;
  }
  if (paid) {
    const often = state.interval === "yearly" ? "Renews yearly" : state.interval === "monthly" ? "Renews monthly" : "Renews";
    const priceNote = state.interval ? ` (${formatBookingsAddonPrice(state.interval)})` : "";
    return `On for this website${priceNote}. ${date ? `${often} on ${date}.` : `${often}.`}`;
  }
  if (isBookingsAddonUnpaid(state.status)) {
    return `Your last payment did not go through. ${state.givenByTeam ? "Our team keeps Bookings on for now." : "New bookings are off until the invoice is paid."}`;
  }
  if (state.givenByTeam) return "Switched on by our team. You are not charged for it.";
  return `Let clients book appointments on your website. ${formatBookingsAddonPrice("monthly")} or ${formatBookingsAddonPrice("yearly")}, on top of your website plan.`;
}

/** Bookings in Billing: what the website has, when it renews, and how to stop it. */
export function BookingsAddonRow({ storeId }: { storeId: string }) {
  const [state, setState] = useState<BookingsAddonState | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const addon = useBookingsAddon(storeId, setState);

  useEffect(() => {
    let current = true;
    fetch(`/api/dashboard/stores/${storeId}/bookings-addon`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as BookingsAddonState;
        if (current) setState(json);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [storeId]);

  const paid = state?.status === "active" || state?.status === "trialing";
  const unpaid = isBookingsAddonUnpaid(state?.status);
  const date = state?.periodEnd ? formatDate(state.periodEnd) : null;

  let buttons: React.ReactNode = null;
  if (state?.canManage) {
    if (asking) {
      buttons = (
        <>
          <Button variant="outline" disabled={addon.busy !== null} onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={addon.busy !== null}
            onClick={async () => {
              if (await addon.cancel()) setAsking(false);
            }}
          >
            {addon.busy === "cancel" ? "Cancelling…" : "Yes, cancel Bookings"}
          </Button>
        </>
      );
    } else if (paid && state.cancelAtPeriodEnd) {
      buttons = (
        <Button variant="outline" disabled={addon.busy !== null || state.blockedReason !== null} onClick={addon.keep}>
          {addon.busy === "keep" ? "Saving…" : "Keep Bookings"}
        </Button>
      );
    } else if (paid || unpaid) {
      buttons = (
        <>
          {unpaid && state.payUrl && (
            <Button asChild>
              <a href={state.payUrl}>Pay invoice</a>
            </Button>
          )}
          <Button variant="outline" onClick={() => setAsking(true)}>
            Cancel add-on
          </Button>
        </>
      );
    } else if (!state.on) {
      buttons = (
        <Button asChild variant="outline">
          <Link href="/dashboard/bookings">See Bookings</Link>
        </Button>
      );
    }
  }

  let text = "Loading…";
  if (failed) text = "Could not load this add-on. Reload the page to try again.";
  else if (state && asking) {
    text = paid
      ? `Bookings stays on until ${date ?? "the end of the time you paid for"}. After that, clients cannot make new bookings. Nothing is deleted.`
      : "The open invoice is no longer collected and the add-on ends now. Nothing is deleted.";
  } else if (state) text = describe(state);

  return (
    <Card data-testid="bookings-addon-card">
      <CardContent className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Add-on</p>
          <p className="mt-1 text-lg font-semibold tracking-tight">Bookings</p>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {text}
          </p>
          {addon.error && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {addon.error}
            </p>
          )}
        </div>
        {buttons && <div className="flex shrink-0 flex-col gap-2 sm:flex-row [&>*]:w-full md:[&>*]:w-auto">{buttons}</div>}
      </CardContent>
    </Card>
  );
}
