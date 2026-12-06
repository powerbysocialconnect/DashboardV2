# Connect a custom domain

Owners can connect a domain on an eligible plan. Open **Dashboard → Domain** to see plan eligibility, instructions for your DNS provider, and the status of each address.

## Connect it yourself

1. Select **Connect it myself**. Enter the address you own, such as `yourbrand.com`, then select **Connect Domain**. For a main domain such as `yourbrand.com` or `yourbrand.co.uk`, PixeoCommerce adds `www` automatically and forwards the address without it to the store. Connecting `shop.yourbrand.com` only changes that subdomain.
2. Open DNS settings at the provider that manages your DNS. DNS settings point your address to the right website. Use the exact host names and values shown for your domain in the dashboard. For a typical main domain, add both records below. If a TXT ownership record appears, add that too.

   | Type | Host or name | Value |
   | --- | --- | --- |
   | A | `@` | `76.76.21.21` |
   | CNAME | `www` | `cname.vercel-dns.com` |

   When moving the main website, remove old A and AAAA records for `@` and conflicting forwarding or parking rules. Keep your MX records and other email settings. With Cloudflare, set the website records to **DNS only** (grey cloud).

3. Select **Check now** after saving your DNS. Changes often take minutes and can take 24–48 hours. PixeoCommerce checks ownership and adds SSL automatically. The first eligible live address becomes the main storefront address. Use **Make main** if the dashboard offers it for another live domain.

| Dashboard status | What it means |
| --- | --- |
| Pending DNS | The records have yet to point to PixeoCommerce. |
| Verifying | PixeoCommerce is checking the records and confirming ownership. |
| Securing | PixeoCommerce is waiting for the secure connection to become available. |
| Live | The address is reachable over HTTPS. |
| Error | Read the reason and select **What to try**. |

## Ask PixeoCommerce to set it up

Select **Request free setup** or **Have Pixeo set it up (included)**. Enter your domain and provider, choose a guided call or official delegate/collaborator access, confirm ownership and submit. Continue the conversation in **Project Messages**. Use the provider’s official access-sharing feature or a guided call. Keep your provider password private.

## Troubleshoot

- **Still pending after 24 hours.** Compare the dashboard records against the provider’s saved settings and look for old A/AAAA records, forwarding or parking on the addresses you are moving.
- **The address without www works.** Check the `www` CNAME and remove conflicting records for `www`.
- **Stuck on Securing.** Check that Cloudflare’s cloud is grey. If the domain already uses CAA records, allow `letsencrypt.org` to issue certificates. [Vercel domain troubleshooting](https://vercel.com/docs/domains/troubleshooting)
- **Email stopped working.** Ask your mail provider to help restore any changed MX or other email records.

## Operations

- DashboardV2 lists the DNS requirements returned by its domain service, including any ownership challenge. The service checks Vercel configuration and HTTPS reachability before showing Live. The domain cron also checks pending addresses.
- Configure `VERCEL_TEAM_ID` for the DashboardV2 Vercel project (`dashboard-v2-l5zp`) alongside the project and API settings. A missing or incorrect team ID can cause an authorization error. Verify the approved live configuration before attempting a spare-domain smoke test.
- For concierge requests, follow up in Project Messages and use a guided call or scoped delegate access. Keep email DNS intact and verify both the main address and its forwarding address after it goes live.
