# Venue Policy Checklist

Complete before enabling live trading for a venue (README 24).

- [ ] Reviewed venue developer terms and program/builder policy.
- [ ] Confirmed API/SDK usage is permitted (no private-dashboard scraping, no auth bypass).
- [ ] Confirmed non-custodial signing flow matches venue's supported model.
- [ ] Builder attribution configured with platform-owned credentials (not user keys).
- [ ] Geographic / eligibility restrictions surfaced to users.
- [ ] Rate limits and retry classification implemented.
- [ ] Incident-response and revocation plan documented.
- [ ] Security review completed.
- [ ] Legal sign-off recorded.

## Polymarket

- [ ] CLOB order submission flow validated against current docs.
- [ ] Builder Program enrollment confirmed.
- [ ] Signed-order verification matches on-chain domain/chainId.
