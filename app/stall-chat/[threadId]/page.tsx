import type { Metadata, Viewport } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { buildFontshareUrl, buildGoogleFontsUrl } from "@/components/themes/shared/tokens";
import { BuyerChatPage } from "@/components/stalls/chat/BuyerChatPage";
import { parseChatToken } from "@/lib/stalls/chatToken";
import { loadStallLook, loadThread } from "@/lib/stalls/messaging";

export const metadata: Metadata = {
  title: "Your stall chat",
  robots: { index: false, follow: false },
  // The private token is in the address, so it must not travel to other sites.
  referrer: "no-referrer",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ threadId: string }>; searchParams: Promise<{ k?: string }> };

export default async function StallChatPage(props: Props) {
  const [{ threadId }, { k = "" }] = await Promise.all([props.params, props.searchParams]);
  let vars: Record<string, string> = {};
  const parsed = parseChatToken(k);
  if (parsed?.threadId === threadId) {
    const admin = createAdminClient();
    const thread = await loadThread(admin, threadId);
    const look = thread && thread.token_version === parsed.version ? await loadStallLook(admin, thread.store_id) : null;
    vars = (look?.vars ?? {}) as Record<string, string>;
  }
  // The stall's own typefaces, as on its pages.
  const [head = "", body = ""] = [vars["--stall-head"], vars["--stall-body"]];
  const fonts = [buildGoogleFontsUrl(head, body), buildFontshareUrl(head, body)].filter((href) => href !== null);

  return (
    <>
      {fonts.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="default" />
      ))}
      <BuyerChatPage threadId={threadId} token={k} vars={vars} />
    </>
  );
}
