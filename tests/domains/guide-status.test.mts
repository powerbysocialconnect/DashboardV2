import assert from "node:assert/strict";
import test from "node:test";
import { describeDomainError, getDomainStatus } from "../../lib/domains/guideStatus.ts";

test("maps the saved verification and SSL statuses to the owner guide", () => {
  assert.equal(getDomainStatus({ verification_status: "pending", ssl_status: "pending" }), "pending");
  assert.equal(getDomainStatus({
    verification_status: "verifying",
    ssl_status: "pending",
    last_error: "DNS records are not yet pointing to PixeoCommerce.",
  }), "verifying");
  assert.equal(getDomainStatus({ verification_status: "verified", ssl_status: "pending" }), "securing");
  assert.equal(getDomainStatus({ verification_status: "verified", ssl_status: "active" }), "live");
  assert.equal(getDomainStatus({ verification_status: "failed", ssl_status: "pending" }), "error");
  assert.equal(getDomainStatus({ verification_status: "verified", ssl_status: "failed" }), "error");
  assert.equal(getDomainStatus({
    verification_status: "pending", ssl_status: "pending", last_error: "Not authorized",
  }), "error");
});

test("gives an actionable explanation for an authorization failure", () => {
  assert.match(describeDomainError("Not authorized") ?? "", /Contact support/);
  assert.equal(describeDomainError("DNS records are not yet pointing to PixeoCommerce."), "DNS records are not yet pointing to PixeoCommerce.");
  assert.equal(describeDomainError(), null);
});
