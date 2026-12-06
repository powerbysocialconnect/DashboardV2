import test from "node:test";
import assert from "node:assert/strict";
import { renderReplyEmail } from "../lib/email/replyEmail";

test("renderReplyEmail escapes HTML, formats date, and includes Outlook-safe shell", () => {
  const rendered = renderReplyEmail({
    storeName: 'Nyla <Studio> & "Co"',
    senderName: "Alex <Team>",
    message: "Line 1 <script>alert(1)</script>\nLine 2",
    createdAt: "2026-12-06T12:00:00Z",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/messages",
  });

  assert.equal(rendered.subject, 'New reply about Nyla <Studio> & "Co"');
  assert.match(rendered.html, /06\/12\/2026/);
  assert.match(rendered.html, /Nyla &lt;Studio&gt; &amp; &quot;Co&quot;/);
  assert.match(rendered.html, /Alex &lt;Team&gt; replied about/);
  assert.match(rendered.html, /Line 1 &lt;script&gt;alert\(1\)&lt;\/script&gt;<br>Line 2/);
  assert.doesNotMatch(rendered.html, /<script>alert/);
  assert.match(rendered.html, /https:\/\/dashboard\.pixeocommerce\.com\/dashboard\/messages/);
  assert.match(rendered.html, /v:roundrect/);
  assert.match(rendered.html, /Reply in Dashboard/);
  assert.match(rendered.text, /Line 1 <script>alert\(1\)<\/script>\nLine 2/);
});

test("renderReplyEmail truncates long messages at 600 chars with dashboard link", () => {
  const longMessage = "A".repeat(650);
  const rendered = renderReplyEmail({
    storeName: "Nyla Studio",
    message: longMessage,
    createdAt: "2026-12-06T12:00:00Z",
    dashboardUrl: "https://www.pixeocommerce.com/dashboard",
  });

  assert.doesNotMatch(rendered.html, new RegExp("A".repeat(601)));
  assert.match(rendered.html, new RegExp(`${"A".repeat(600)}\\.\\.\\.`));
  assert.match(rendered.html, /Read the full message in your dashboard\./);
  assert.match(rendered.html, /https:\/\/www\.pixeocommerce\.com\/dashboard/);
  assert.match(rendered.text, /Read the full message in your dashboard: https:\/\/www\.pixeocommerce\.com\/dashboard/);
});

test("renderReplyEmail renders safe attachment row and ignores unsafe URLs", () => {
  const withAttachment = renderReplyEmail({
    storeName: "Nyla Studio",
    message: "See attached.",
    attachmentUrl: "https://cdn.example.com/files/Homepage%20preview.pdf",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/messages",
  });
  assert.match(withAttachment.html, /Attachment:/);
  assert.match(withAttachment.html, /Homepage preview\.pdf/);
  assert.match(withAttachment.html, /https:\/\/cdn\.example\.com\/files\/Homepage%20preview\.pdf/);

  const unsafeAttachment = renderReplyEmail({
    storeName: "Nyla Studio",
    message: "See attached.",
    attachmentUrl: "javascript:alert(1)",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/messages",
  });
  assert.doesNotMatch(unsafeAttachment.html, /Attachment:/);
  assert.doesNotMatch(unsafeAttachment.html, /javascript:/);
});
