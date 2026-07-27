# Architecture

## Services (Railway)

- **web** (Next.js) — UI, wallet connection, secure trade confirmation & signing.
- **api** (Fastify) — auth, order intents, signature verification, venue routing, stable DB writes, bot APIs.
- **worker** — alert evaluation, reconciliation, notifications, cleanup, snapshots, stream supervision.
- **discord-bot** / **telegram-bot** — thin interaction layers; wallet actions redirect to web signing.
- **postgres** — stable, user-owned data only.

## Packages

- `@app/config` — typed env validation + feature-flag service.
- `@app/domain` — unified types (venue/instrument/order/adapter), decimal-safe money, normalized errors.
- `@app/venue-core` — adapter registry, mock adapter, shared adapter contract suite.
- `@app/database` — Prisma client + schema.

## Data flow rules

- Market data is fetched live from venue APIs/streams → short-TTL cache (memory/Redis) → client.
- PostgreSQL stores stable references and user-owned records only. Never live prices.
- Execution values in receipts are historical (`executionPrice`), never `current_*`.

## Venue adapter model

All venues implement `VenueAdapter` and declare `VenueCapabilities`. The UI and bots
derive available controls from capabilities. Routing is by `Venue` through
`VenueAdapterRegistry`.

## Non-custodial signing

Order intent → backend validation → **user wallet signs in browser** → backend verifies
signature → backend submits to venue → receipt. Bots create drafts and hand off to a
secure, single-use, 5-minute website confirmation URL for signing.
