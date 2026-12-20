import type { Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildFontshareUrl, buildGoogleFontsUrl } from "@/components/themes/shared/tokens";
import { BuyerChatPage } from "@/components/stalls/chat/BuyerChatPage";
import { requireBuyer } from "@/lib/stalls/buyer";
import { chatToken } from "@/lib/stalls/chatToken";
import { loadStallLook, loadThread } from "@/lib/stalls/messaging";

export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };
export const dynamic = "force-dynamic";

/** The same chat as the emailed private link, opened from the account after an ownership check. */
export default async function BuyingChatPage({ params }: { params: Promise<{ threadId: string }> }) {
  const { threadId } = await params;
  const { admin, buyer } = await requireBuyer(`/buying/messages/${threadId}`);
  const thread = await loadThread(admin, threadId);
  if (!thread || thread.buyer_user_id !== buyer.userId) notFound();
  const vars = ((await loadStallLook(admin, thread.store_id))?.vars ?? {}) as Record<string, string>;
  const [head = "", body = ""] = [vars["--stall-head"], vars["--stall-body"]];
  const fonts = [buildGoogleFontsUrl(head, body), buildFontshareUrl(head, body)].filter((href) => href !== null);

  return (
    <>
      {fonts.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="default" />
      ))}
      <p style={{ margin: 0, padding: 12 }}>
        <Link href="/buying/messages">Back to messages</Link>
      </p>
      <BuyerChatPage threadId={thread.id} token={chatToken(thread.id, thread.token_version)} vars={vars} />
    </>
  );
}
