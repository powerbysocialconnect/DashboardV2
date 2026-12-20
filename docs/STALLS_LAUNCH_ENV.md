# Domain buying: what must be set before it goes live

Domain orders serve stalls, stores and websites (the `lane` column on `stall_domain_orders`).

## Migrations (run on live before deploying, in order)

1. `20261220250000_stall_domain_orders.sql` (the orders table)
2. `20261220260000_stall_domain_renewals.sql` (renewal reminder stamps)
3. `20261220270000_domain_orders_lane.sql` (lane: stall, store, website; existing rows are stalls)

All three are additive.

## Environment

| Variable | Needed for |
| --- | --- |
| `DOMAIN_PURCHASE=1` (or the older `STALL_DOMAIN_PURCHASE=1`) | Turns buying on for every lane. Off by default: without it the card says buying is not available. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Checkout and the webhook that marks an order paid. Buying also stays off without a Stripe key. |
| `RESEND_API_KEY` | Owner emails (domain live, renewal) and the admin alert. Without it emails are skipped and logged. |
| `ADMIN_NOTIFICATION_EMAIL` | Where the founder alert goes for a new paid order and for renewals. If unset, nobody is emailed (the admin badge still shows); the queue retries the alert once it is set. |
| `STALL_AUTO_DOMAIN_BUY` | Leave unset. Automatic registrar buying is not used; admins buy by hand. |

## Manual buying

Register paid domains at Cloudflare (cheapest renewal), then in Admin > Stalls > Domains press Mark purchased, Connect, and Mark active. Every order shows its lane.
