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
routes. They are NOT user wallet keys, are never logged or persisted to PostgreSQL, and are
attached to each CLOB order during order preparation (Milestones 5–6). Market-data reads do
not use them. `PolymarketAdapter.hasBuilderAttribution()` reports whether fee earning is
configured.
