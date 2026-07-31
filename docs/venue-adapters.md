# Venue Adapters

All venues implement `VenueAdapter` (`@app/domain`) and declare `VenueCapabilities`.
Routing is by `Venue` through `VenueAdapterRegistry` (`@app/venue-core`). The UI and bots
derive available controls from capabilities — never hard-code per-venue assumptions.

## Shared utilities (`@app/venue-core`)

- `MemoryTtlCache` — short-TTL, single-flight in-process cache. The ONLY place live market
  values live between fetches. Never persisted to PostgreSQL.
- `ReconnectingStream` — transport-agnostic stream manager: exponential backoff + jitter,
  heartbeats, automatic re-subscription. Socket factory and timers are injected for testing.
- `describeVenueAdapterContract` — shared contract suite. Market-data-only adapters pass
  `{ supportsOrderPrep: false }` until their trading milestone.

## Polymarket (`@app/venue-polymarket`)

- **Gamma** (`gammaUrl`) — market catalog: search + detail. Gamma encodes `outcomes`,
  `outcomePrices`, and `clobTokenIds` as JSON-encoded strings; mappers parse defensively.
- **CLOB** (`clobUrl`) — order book by `token_id` (the outcome's CLOB asset id).
- **WebSocket** (`wsUrl`) — market channel; subscribe by asset id, parse `book` / `price_change`.
- **Cache TTLs**: search 15s, market detail 5s, order book 1s.
- **Trading** (`prepareOrder`/`verifySignedOrder`/`submitSignedOrder`) rejects with
  `UNSUPPORTED_OPERATION` until Milestones 5–6 and stays behind `FEATURE_POLYMARKET_TRADING`.

### Builder attribution (Builders Program)

`PolymarketConfig.builder` carries **platform-owned** builder credentials
(`builderCode`, `apiKey`, `apiSecret`, `passphrase`) from env
(`POLYMARKET_BUILDER_*`). These are how the platform earns a share of fees on orders it
routes. They are NOT user wallet keys, are never logged or persisted to PostgreSQL.
`PolymarketAdapter.hasBuilderAttribution()` reports whether fee earning is configured.

### Live execution (Milestone 6)

Order signing is EIP-712 over the CLOB `Order` struct
(`salt, maker, signer, tokenId, makerAmount, takerAmount, side, signatureType, timestamp,
metadata, builder`), domain `Polymarket CTF Exchange`/v1 on Polygon (chainId 137), verifying
contract `0xE111…996B` (standard) or `0xe222…0F59` (neg-risk).

The **`builder` bytes32 field carries attribution and is set before signing**, so it is
serialized on-chain and trade volume is credited to the platform's builder account.
`toBuilderBytes32(code)` serializes the code (address left-padded; string right-padded).

Non-custodial flow: `prepareOrder` builds the order with the builder code embedded and returns
JSON-safe typed data → the browser wallet signs (`eth_signTypedData_v4`) → `verifySignedOrder`
uses viem `verifyTypedData` to confirm the signature recovers to `signer` **and** that the
`builder` field was not stripped (fee protection) → `submitSignedOrder` posts to
`POST /order` with L2 HMAC headers (`l2-auth.ts`). The server never signs with a user key.

Trading is gated by `tradingEnabled` (`FEATURE_POLYMARKET_TRADING && FEATURE_LIVE_TRADING`);
otherwise prepare/verify/submit reject with `UNSUPPORTED_OPERATION`.

**Integration-pinned:** amount decimals/rounding, neg-risk detection, `signatureType`
(EOA vs proxy/safe), and the domain name/version must be cross-checked against the official
`@polymarket/client` SDK + live venue before the allowlisted beta.
