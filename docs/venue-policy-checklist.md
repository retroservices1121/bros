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

- [x] CLOB order submission flow implemented against current docs (EIP-712 Order + `POST /order`).
- [x] Builder attribution embedded in the signed order (`builder` bytes32) and verified intact.
- [x] Signed-order verification matches on-chain domain/chainId (137, CTF Exchange).
- [ ] Builder Program enrollment confirmed; real builder code provisioned.
- [ ] Amount decimals / neg-risk domain / signatureType cross-checked vs `@polymarket/client`.
- [ ] Client-side CLOB credential derivation (CLIENT_ONLY) validated end-to-end.
- [ ] Allowlisted beta with `FEATURE_LIVE_TRADING=true` only after security review.
