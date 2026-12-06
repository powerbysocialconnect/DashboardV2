export const DOMAIN_APEX_TARGET = "76.76.21.21";
export const DOMAIN_CNAME_TARGET = "cname.vercel-dns.com";

export interface DnsRecordHint {
  type: string;
  host: string;
  value: string;
  note?: string;
}
