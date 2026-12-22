import type { Metadata } from "next";
import { sanitizeCallbackNextPath } from "@/lib/auth/callbackNext";
import { SignInClient } from "./SignInClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in to your buying", referrer: "no-referrer" };

type Query = { next?: string; handoff?: string; state?: string; return?: string; with?: string };

export default async function BuyingSignInPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <SignInClient
      next={sanitizeCallbackNextPath(query.next) ?? "/buying"}
      handoff={query.handoff && query.return && query.state ? { subdomain: query.handoff, returnUrl: query.return, state: query.state } : null}
      withGoogle={query.with === "google"}
    />
  );
}
