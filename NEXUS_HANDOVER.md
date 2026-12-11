
## Core live-store standard
Audit Core header, footer and real storefront entry points; capture baseline, fix theme-local issues, and verify. Next: map live renderers.

**PARTIAL, ready for review.** Header now wraps the mobile wordmark, footer drops empty link/social columns and respects cleared optional copy. Regression test added. Typecheck and theme:check passed; unit results 427 pass / six older failures. Test storefront at 390 and 1440 rendered the full wordmark, one real discount and no horizontal overflow. Before images are Axel's audit baseline; after images use the isolated Nexus catalog, so they are not pixel comparisons. Shared collection placeholder and localhost canonical redirect are unmodified. Next: review Core changes, confirm full theme suite, then verify dashboard save/clear, font changes and fresh-store visual parity.
