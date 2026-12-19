import type { Metadata } from "next";
import { UnsubscribeForm } from "@/components/stalls/chat/UnsubscribeForm";

export const metadata: Metadata = { title: "Stall emails", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function UnsubscribePage(props: { searchParams: Promise<{ email?: string; k?: string }> }) {
  const { email = "", k = "" } = await props.searchParams;
  return <UnsubscribeForm email={email} token={k} />;
}
