# Multi-Venue Trading Terminal

A non-custodial multi-venue trading terminal for prediction markets and perpetuals
(Polymarket first), accessible through the web, Discord, and Telegram.

> **Full implementation specification:** [`MULTI_VENUE_TRADING_TERMINAL_README.md`](./MULTI_VENUE_TRADING_TERMINAL_README.md)
>
> **Milestone progress:** [`docs/milestones.md`](./docs/milestones.md)

## Non-negotiables

- **No custody.** No deposits, withdrawals, balance holding, or key/seed storage.
- **No stale market DB.** Live prices/books/candles are never persisted in PostgreSQL.
- **Non-custodial signing.** Every wallet action is signed by the user; bots redirect to secure website signing.
- **Deterministic core.** Analytics, risk, and challenge rules use deterministic code — no paid AI.

## Stack

TypeScript monorepo · pnpm workspaces · Turborepo · Next.js (web) · Fastify (api) ·
Node workers/bots · Prisma + PostgreSQL · Zod · decimal.js · Vitest.

## Layout

```
apps/       web · api · worker · discord-bot · telegram-bot
packages/   config · domain · venue-core · database (+ more per milestone)
prisma/     schema.prisma
docs/       architecture, milestones, integration versions, legal/policy
```

## Quick start

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres      # requires Docker
pnpm --filter @app/database prisma:migrate   # once DB is up
pnpm build
pnpm test
pnpm dev
```

### Ports

| Service      | Port  |
|--------------|-------|
| web          | 3000  |
| api          | 4000  |
| telegram-bot | 4100  |
| postgres     | 5432  |

Health: `GET /health/live`, `GET /health/ready` (api).

## Status

**Milestone 0 — Repository foundation.** Monorepo, typed env + feature flags,
unified domain model, mock venue adapter, Prisma foundation, health-only services, CI.
Live trading is disabled (`FEATURE_LIVE_TRADING=false`).
