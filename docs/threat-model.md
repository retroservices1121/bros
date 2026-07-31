# Threat Model — Order Signing & Execution

Scope: the non-custodial order flow (M5) and Polymarket live execution (M6).

## Assets
- User wallet control (private keys stay in the user's wallet — never on the server).
- Builder attribution (platform fee revenue).
- Session and secure-action tokens.
- Order integrity (fields the user reviewed vs. what is submitted).

## Trust boundaries
- Browser wallet ↔ web app ↔ API ↔ venue (CLOB). Bots may initiate but never authorize.

## Key threats & mitigations
- **Server-side key theft** → N/A: the server never holds or signs with user keys. Signing is
  always the browser wallet (EIP-712). Verified by `verifySignedOrder` recovering to the signer.
- **Order tampering (fields changed after review)** → the wallet signs the exact EIP-712 order;
  `verifyTypedData` fails if any field differs. A prepared order's fingerprint is stored.
- **Builder attribution stripping** (removing our fee) → `verifySignedOrder` asserts the signed
  order's `builder` field equals the configured code; mismatch → `ORDER_REJECTED`.
- **Replay / duplicate submission** → idempotency ledger (same key + content submits once);
  secure token is single-use and 5-minute; consumed on submit.
- **Stale price execution** → confirmation re-fetches live price; movement beyond threshold forces
  re-review; editing a draft invalidates outstanding tokens.
- **CSRF** → Origin check on state-changing routes + `SameSite=strict`, `HttpOnly` cookies.
- **Bot impersonation** → internal endpoints require the service secret (constant-time compare).
- **Credential leakage** → CLOB L2 creds are ephemeral (CLIENT_ONLY), never persisted or logged;
  log redaction covers signatures/tokens/secrets.
- **Withdrawals / payout redirection** → no withdrawal or payout-address endpoints exist.

## Residual risks / before beta
- Live builder + CLOB credential provisioning and the client-side credential derivation path.
- Official-SDK cross-check of amount decimals, neg-risk domain, and `signatureType`.
- Formal external security review; allowlisted beta; `FEATURE_LIVE_TRADING` stays off until then.
