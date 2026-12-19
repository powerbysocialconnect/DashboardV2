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
import { chatToken, isUnsubscribeToken, parseChatToken, threadIdFromToken, unsubscribeToken } from "@/lib/stalls/chatToken";

test("offer amounts are read as pence and must be a real saving", () => {
  assert.equal(parseOfferPence("£24.50"), 2450);
  assert.equal(parseOfferPence("24,5"), 2450);
  assert.equal(parseOfferPence("-3"), 0);
  assert.equal(parseOfferPence("1e3"), 0);
  assert.equal(offerProblem(2450, 4800), null);
  assert.match(offerProblem(4800, 4800) ?? "", /lower than/);
  assert.match(offerProblem(50, 4800) ?? "", /start at 1\.00/);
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
    assert.deepEqual(parseChatToken(chatToken("11111111-1111-4111-8111-111111111111", 3)), {
      threadId: "11111111-1111-4111-8111-111111111111",
      version: 3,
    });
    // Another version's signature does not carry over, and the link dies after 90 days.
    const [id, exp, , sig] = chatToken("11111111-1111-4111-8111-111111111111", 0).split(".");
    assert.equal(parseChatToken([id, exp, "1", sig].join(".")), null);
    assert.equal(parseChatToken(token, Date.now() + 91 * 86_400_000), null);
    assert.ok(parseChatToken(token, Date.now() + 89 * 86_400_000));
    assert.equal(parseChatToken("11111111-1111-4111-8111-111111111111.deadbeef"), null);
    assert.ok(isUnsubscribeToken("a@example.com", unsubscribeToken("a@example.com")));
    assert.ok(!isUnsubscribeToken("b@example.com", unsubscribeToken("a@example.com")));
  } finally {
    if (saved === undefined) delete process.env.STALL_CHAT_SECRET;
    else process.env.STALL_CHAT_SECRET = saved;
  }
});

test("chat links need their own secret and fail closed", () => {
  const keep = { chat: process.env.STALL_CHAT_SECRET, store: process.env.STOREFRONT_ACCESS_SECRET, role: process.env.SUPABASE_SERVICE_ROLE_KEY };
  delete process.env.STALL_CHAT_SECRET;
  process.env.STOREFRONT_ACCESS_SECRET = "storefront-secret-long-enough";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key-long-enough";
  try {
    assert.throws(() => chatToken("11111111-1111-4111-8111-111111111111"), /STALL_CHAT_SECRET/);
    process.env.STALL_CHAT_SECRET = "short";
    assert.throws(() => chatToken("11111111-1111-4111-8111-111111111111"), /STALL_CHAT_SECRET/);
  } finally {
    for (const [k, v] of [["STALL_CHAT_SECRET", keep.chat], ["STOREFRONT_ACCESS_SECRET", keep.store], ["SUPABASE_SERVICE_ROLE_KEY", keep.role]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("hidden and spelled-out web addresses are caught", () => {
  for (const text of [
    "see example.shop", "pay at pixeo.pl please", "visit my-site.de", "wa\u200Bw.pay.me", "go to pay[.]me/x", "pay(dot)co",
    "bad site dot com", "\uFF57\uFF57\uFF57.bad.com", "HTTP://x", "try shop.xyz/now",
  ]) assert.ok(containsLink(text), text);
  for (const text of ["Is it a size 8.5?", "e.g. tomorrow", "It weighs 3.5kg", "Thanks. See you.", "Is it new? Yes."]) {
    assert.ok(!containsLink(text), text);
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
