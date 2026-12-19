import test from "node:test";
import assert from "node:assert/strict";
import {
  canAnswerOffer,
  cleanEmail,
  containsLink,
  offerProblem,
  offerState,
  parseOfferPence,
  type OfferRow,
} from "@/lib/stalls/messageRules";
import { stallEmailContent } from "@/lib/stalls/emailContent";
import { renderStallEmail } from "@/lib/email/render";
import { chatToken, isUnsubscribeToken, threadIdFromToken, unsubscribeToken } from "@/lib/stalls/chatToken";

test("offer amounts are read as pence and must be a real saving", () => {
  assert.equal(parseOfferPence("£24.50"), 2450);
  assert.equal(parseOfferPence("24,5"), 2450);
  assert.equal(parseOfferPence("-3"), 0);
  assert.equal(parseOfferPence("1e3"), 0);
  assert.equal(offerProblem(2450, 4800), null);
  assert.match(offerProblem(4800, 4800) ?? "", /lower than/);
  assert.match(offerProblem(50, 4800) ?? "", /£1\.00/);
});

test("links are spotted and ordinary sentences are not", () => {
  for (const text of ["see https://x.test", "go to www.pay.me", "mail me at bad-site.co.uk"]) assert.ok(containsLink(text), text);
  for (const text of ["Is it size M?", "Would you take £20. Thanks", "e.g. tomorrow"]) assert.ok(!containsLink(text), text);
  assert.equal(cleanEmail("  Buyer@Example.com "), "buyer@example.com");
  assert.equal(cleanEmail("a@b.com,c@d.com"), "");
});

test("only the other side answers a waiting offer, and time ends it", () => {
  const offer = { status: "pending", made_by: "buyer", expires_at: new Date(Date.now() + 60_000).toISOString() } as OfferRow;
  assert.ok(canAnswerOffer(offer, "seller"));
  assert.ok(!canAnswerOffer(offer, "buyer"));
  assert.equal(offerState(offer, Date.now() + 120_000), "expired");
  assert.ok(!canAnswerOffer(offer, "seller", Date.now() + 120_000));
});

test("chat and unsubscribe links cannot be altered", () => {
  const saved = process.env.STALL_CHAT_SECRET;
  process.env.STALL_CHAT_SECRET = "test-secret-long-enough";
  try {
    const token = chatToken("11111111-1111-4111-8111-111111111111");
    assert.equal(threadIdFromToken(token), "11111111-1111-4111-8111-111111111111");
    assert.ok(!threadIdFromToken(token.replace("1", "2")));
    assert.ok(isUnsubscribeToken("a@example.com", unsubscribeToken("a@example.com")));
    assert.ok(!isUnsubscribeToken("b@example.com", unsubscribeToken("a@example.com")));
  } finally {
    if (saved === undefined) delete process.env.STALL_CHAT_SECRET;
    else process.env.STALL_CHAT_SECRET = saved;
  }
});

test("stall emails carry the words safely and an unsubscribe link", () => {
  const mail = renderStallEmail(
    stallEmailContent({
      kind: "offer",
      to: "seller",
      brand: { name: "Replay Rack" },
      buyerName: "Sam\r\nBcc: x",
      itemTitle: "Denim <jacket>",
      text: "<script>alert(1)</script>",
      facts: [["Offer", "£30.00"]],
      url: "https://dashboard.pixeocommerce.com/dashboard/stall/messages/1",
      unsubscribeUrl: "https://dashboard.pixeocommerce.com/stall-chat/unsubscribe?x=1",
    })
  );
  assert.ok(!mail.html.includes("<script>alert"));
  assert.ok(!/[\r\n]/.test(mail.subject));
  assert.match(mail.html, /Turn off stall emails/);
  assert.match(mail.html, /£30\.00/);
});
