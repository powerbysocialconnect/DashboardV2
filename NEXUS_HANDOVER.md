
## Core live-store standard
Audit Core header, footer and real storefront entry points; capture baseline, fix theme-local issues, and verify. Next: map live renderers.

**PARTIAL, ready for review.** Header now wraps the mobile wordmark, footer drops empty link/social columns and respects cleared optional copy. Regression test added. Typecheck and theme:check passed; unit results 427 pass / six older failures. Test storefront at 390 and 1440 rendered the full wordmark, one real discount and no horizontal overflow. Before images are Axel's audit baseline; after images use the isolated Nexus catalog, so they are not pixel comparisons. Shared collection placeholder and localhost canonical redirect are unmodified. Next: review Core changes, confirm full theme suite, then verify dashboard save/clear, font changes and fresh-store visual parity.

Review follow-up: restored cleared footer defaults; centered wordmark at 390 and 1440. Fresh/default test store and demo both render the Core product-grid shell with no overflow; catalogs differ (3 real test products vs 12 fixtures). Next: authenticated dashboard checks and suite summary.

**Verified:** guarded nexus-test DB round-trip rendered custom and cleared values for announcement, header, featured products and footer; Georgia and both colours applied, then Inter and default colours returned. Original editable data restored; only automatic updated_at changed. Full suite 122 passed, six timeouts, seven skipped; all six passed serially. Founder UI pass remains separate.
