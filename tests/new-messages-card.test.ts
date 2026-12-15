/** Home-page card for unread website contact enquiries: hidden at 0, site words per plan. */
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NewMessagesCard } from "../components/dashboard/NewMessagesCard";
import { siteWords } from "../lib/dashboard/siteWords";

const render = (count: number, isSiteMode: boolean) =>
  renderToStaticMarkup(
    React.createElement(NewMessagesCard, { count, words: siteWords(isSiteMode) })
  );

test("the card is hidden when there are no unread enquiries", () => {
  assert.equal(render(0, true), "");
  assert.equal(render(0, false), "");
});

test("a website owner sees the card with the website wording and a link to the messages", () => {
  const html = render(3, true);
  assert.match(html, /You have 3 new messages from your website/);
  assert.match(html, /Read messages/);
  assert.match(html, /href="\/dashboard\/messages#website-enquiries"/);
  assert.match(html, /Visitors sent these through your website contact form\./);
  assert.doesNotMatch(html, /store/i, "a website never says store");
});

test("a shop owner sees the card with the shop wording", () => {
  const html = render(2, false);
  assert.match(html, /You have 2 new messages from your store/);
  assert.match(html, /Shoppers sent these through your store contact form\./);
});

test("one enquiry reads in the singular", () => {
  const html = render(1, true);
  assert.match(html, /You have 1 new message from your website/);
  assert.match(html, /A visitor sent this through your website contact form\./);
  assert.doesNotMatch(html, /Visitors sent these/);
});

test("two or more enquiries read in the plural", () => {
  const html = render(2, true);
  assert.match(html, /You have 2 new messages from your website/);
  assert.match(html, /Visitors sent these through your website contact form\./);
  assert.doesNotMatch(html, /A visitor sent this/);
});
