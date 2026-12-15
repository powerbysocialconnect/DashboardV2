"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DOMAIN_APEX_TARGET, DOMAIN_CNAME_TARGET, type DnsRecordHint } from "@/lib/domains/records";

export const DNS_PROVIDERS = [
  { label: "GoDaddy", location: "Open My Products, find your domain and choose DNS or Manage DNS." },
  { label: "Namecheap", location: "Open Domain List, choose Manage next to your domain, then Advanced DNS." },
  { label: "IONOS", location: "Go to Domains & SSL, select your domain and open DNS." },
  { label: "123-reg", location: "In your Control Panel, select the domain and open Manage DNS or Advanced DNS." },
  { label: "Cloudflare", location: "Select your site and open DNS, then Records.", detail: "Set both website records to DNS only (grey cloud) so PixeoCommerce can verify them and secure your domain." },
  { label: "Squarespace Domains", location: "Select your domain in the Domains dashboard and open DNS Settings. Domains moved from Google Domains are managed here." },
  { label: "Hostinger", location: "In hPanel, select your domain and open DNS / Nameservers." },
  { label: "Wix", location: "Go to Domains, open the Domain Actions menu next to your domain and choose Manage DNS Records." },
  { label: "Porkbun", location: "In Domain Management, open the DNS records for your domain." },
  { label: "Fasthosts", location: "In the Control Panel, open Hosting & Domains, then Domain Names. Select your domain and choose Configure Advanced DNS." },
  { label: "Other / not sure", location: "Open the account that manages your DNS and look for DNS Settings or Manage DNS." },
];

const DEFAULT_RECORDS: DnsRecordHint[] = [
  { type: "A", host: "@", value: DOMAIN_APEX_TARGET },
  { type: "CNAME", host: "www", value: DOMAIN_CNAME_TARGET },
];

export function DomainOverview({ onBuyDomain, helpHref }: { onBuyDomain?: () => void; helpHref?: string }) {
  const w = useSiteWords();
  return (
    <section className="space-y-4 rounded-lg border bg-muted/30 p-4 sm:p-5" aria-labelledby="domain-guide-title">
      <h3 id="domain-guide-title" className="text-base font-semibold">How connecting your domain works</h3>
      <ol className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <li className="flex min-w-0 items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">1</span>
          <div>
            <h4 className="text-sm font-semibold">Add your domain</h4>
            <p className="mt-1 text-sm text-muted-foreground">Enter your web address, like <strong>yourbrand.com</strong>. We add <strong>www</strong> and forward the address without it to your {w.site}.</p>
          </div>
        </li>
        <li className="flex min-w-0 items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">2</span>
          <div>
            <h4 className="text-sm font-semibold">Update DNS at your provider</h4>
            <p className="mt-1 text-sm text-muted-foreground">DNS settings point your domain to your {w.site}. Copy the A and CNAME records below, plus a TXT ownership record if one appears.</p>
          </div>
        </li>
        <li className="flex min-w-0 items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">3</span>
          <div>
            <h4 className="text-sm font-semibold">We verify and secure it</h4>
            <p className="mt-1 text-sm text-muted-foreground">This usually takes minutes, but can take 24–48 hours. We add SSL automatically so visitors get a secure connection.</p>
          </div>
        </li>
      </ol>
      {(onBuyDomain || helpHref) && (
        <p className="flex flex-wrap items-center gap-x-1 border-t pt-2 text-sm text-muted-foreground">
          {onBuyDomain ? "Rather not do it yourself?" : "Stuck?"}
          {onBuyDomain ? (
            <Button asChild variant="link" className="h-auto min-h-10 px-1 py-0 underline">
              <a href="#domain-setup" onClick={onBuyDomain}>Get a domain from us</a>
            </Button>
          ) : (
            <Button asChild variant="link" className="h-auto min-h-10 px-1 py-0 underline"><a href={helpHref}>Ask a question in Project Messages</a></Button>
          )}
        </p>
      )}
    </section>
  );
}

export function DomainBuyingNote() {
  const w = useSiteWords();
  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      <strong className="text-foreground">Don&apos;t have a domain yet?</strong>{" "}
      Buy a <strong>.com</strong> or <strong>.co.uk</strong> that matches your {w.site} name from{" "}
      <a className="font-medium text-foreground underline underline-offset-4" href="https://www.namecheap.com/domains/">Namecheap</a>,{" "}
      <a className="font-medium text-foreground underline underline-offset-4" href="https://www.godaddy.com/domains">GoDaddy</a> or{" "}
      <a className="font-medium text-foreground underline underline-offset-4" href="https://domains.squarespace.com/">Squarespace Domains</a>.
    </p>
  );
}

interface RecordGroup {
  name: string;
  records: DnsRecordHint[];
}

export function DomainProviderGuide({ groups }: { groups: RecordGroup[] }) {
  const [providerName, setProviderName] = useState("GoDaddy");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const provider = DNS_PROVIDERS.find(({ label }) => label === providerName) ?? DNS_PROVIDERS[0];
  const recordGroups = groups.length ? groups : [{ name: "", records: DEFAULT_RECORDS }];
  const updatesRoot = recordGroups.some(({ records }) => records.some(({ type, host }) => type === "A" && host === "@"));

  async function copyField(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
    } catch {
      toast.error("Couldn’t copy. Select and copy the text directly.");
    }
  }

  return (
    <section id="domain-provider-guide" className="scroll-mt-24 space-y-4 rounded-lg border p-4 sm:p-5" aria-labelledby="provider-guide-title">
      <div className="space-y-2">
        <h3 id="provider-guide-title" className="text-base font-semibold">DNS records and provider instructions</h3>
        <Label htmlFor="dns-provider-select" className="block">Your DNS provider</Label>
        <select id="dns-provider-select" value={providerName} onChange={(event) => setProviderName(event.target.value)}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs">
          {DNS_PROVIDERS.map(({ label }) => <option key={label}>{label}</option>)}
        </select>
      </div>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
        <li>{provider.location}</li>
        <li>{updatesRoot
          ? <>When moving your main website, delete old A and AAAA records for <code>@</code> (the address without <code>www</code>) and remove old forwarding or parking for those website addresses.</>
          : <>Remove any old forwarding or parking and conflicting records for the exact website address below. Leave <code>@</code> alone if you are only connecting a subdomain.</>}</li>
        <li>Enter the records below. Leave your email records in place.{provider.detail && <> {provider.detail}</>}</li>
      </ol>
      {!groups.length && <p className="text-sm text-muted-foreground">These are the usual records for a new domain. After adding yours, use the records shown for your address.</p>}
      {recordGroups.map(({ name, records }) => (
        <div key={name} className="space-y-2">
          {name && <h4 className="break-all text-sm font-semibold">{name}</h4>}
          {records.length === 0 && <p className="text-sm text-muted-foreground">No records have been provided for this address yet.</p>}
          {records.map((record) => (
            <div key={JSON.stringify(record)} className="grid min-w-0 gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,2fr)]">
              <Badge variant="outline" className="w-fit self-start">{record.type}</Badge>
              {(["host", "value"] as const).map((field) => {
                const fieldLabel = field === "host" ? "Host or name" : "Value";
                const key = JSON.stringify([name, record.type, record.host, record.value, field]);
                const copied = copiedField === key;
                return (
                  <div key={field} className="flex min-w-0 items-center justify-between gap-2 rounded bg-background py-1 pl-2 pr-1">
                    <div className="min-w-0">
                      <span className="block text-xs text-muted-foreground">{fieldLabel}</span>
                      <code className="block break-all text-xs sm:text-sm">{record[field]}</code>
                    </div>
                    <Button type="button" size="sm" variant="ghost" className="h-11 shrink-0 px-2"
                      aria-label={`${copied ? "Copied" : "Copy"} ${record.type} ${fieldLabel.toLowerCase()} for ${record.host}`}
                      onClick={() => void copyField(key, record[field])}>
                      {copied ? <Check className="mr-1 size-3.5" /> : <Copy className="mr-1 size-3.5" />}
                      <span role={copied ? "status" : undefined}>{copied ? "Copied" : "Copy"}</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

const TROUBLESHOOTING = [
  { title: "Still pending after 24 hours?", detail: "Compare the records above with your provider’s settings. Remove conflicts on the addresses you are connecting, check for a TXT ownership record, then select Check now. Changes may take up to 48 hours." },
  { title: "Using Cloudflare?", detail: "Open DNS and switch the website records to DNS only (grey cloud). This lets PixeoCommerce verify your domain and add SSL." },
  { title: "Your domain works without www, but not with www?", detail: "Check that the www CNAME matches the value shown above. Remove any other website record or forwarding rule using the www name." },
  { title: "Stuck on Securing?", detail: "CAA records say who can issue a security certificate. If you already use CAA records, add permission for letsencrypt.org. Your DNS provider can help with the format." },
  { title: "Email stopped working?", detail: "Keep your MX records and any other settings your mail provider supplied. If they were changed, ask your mail provider to help restore them." },
];

export function DomainTroubleshooting() {
  return (
    <section id="domain-troubleshooting" className="scroll-mt-24 rounded-lg border px-4 py-3 sm:px-5" aria-labelledby="domain-troubleshooting-title">
      <h3 id="domain-troubleshooting-title" className="text-base font-semibold">Troubleshooting</h3>
      <Accordion type="single" collapsible>
        {TROUBLESHOOTING.map(({ title, detail }) => (
          <AccordionItem key={title} value={title} className="last:border-b-0">
            <AccordionTrigger className="text-left text-sm">{title}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{detail}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
